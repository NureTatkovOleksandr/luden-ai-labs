using Application.Abstractions.Interfaces.Repository;
using Application.Abstractions.Interfaces.Services;
using Application.Pricing;
using Entities.Enums;
using Entities.Models;

namespace Application.Services;

public sealed class StripeService(
    IStripePaymentGateway gateway,
    IConfirmedPaymentDelivery delivery,
    IBillService bills,
    IUserService users,
    IGenericRepository<BillItem> billItems) : IStripeService
{
    public async Task<string> CreatePaymentIntentAsync(ulong userId, ulong billId)
    {
        if (await users.GetByIdAsync(userId) == null)
            throw new InvalidOperationException("User is unavailable.");
        var bill = await bills.GetByIdAsync(billId);
        if (bill == null || bill.UserId != userId)
            throw new UnauthorizedAccessException("Bill does not belong to this user.");
        if (bill.Status != BillStatus.Pending || bill.Currency != "EUR")
            throw new InvalidOperationException("Bill is not payable in EUR.");
        if (!(await billItems.GetAllAsync()).Any(item => item.BillId == billId))
            throw new InvalidOperationException("Bill has no items.");
        var amountCents = EuroMoney.ExactBillCents(bill.TotalAmount);
        var intent = await gateway.CreateAsync(amountCents, bill.Currency, userId, billId);
        return intent.ClientSecret;
    }

    public async Task<PaymentOrder?> UpdatePaymentStatusAsync(ulong userId, string paymentIntentId, string paymentMethod, string action)
    {
        var current = await gateway.GetAsync(paymentIntentId);
        var bill = await VerifyAsync(current, userId);
        StripePayment updated;
        if (string.Equals(action, "confirm", StringComparison.OrdinalIgnoreCase))
            updated = current.Status == "succeeded" ? current : await gateway.ConfirmAsync(paymentIntentId, paymentMethod);
        else if (string.Equals(action, "cancel", StringComparison.OrdinalIgnoreCase))
            updated = await gateway.CancelAsync(paymentIntentId);
        else
            throw new InvalidOperationException("Unsupported Stripe action.");
        await VerifyAsync(updated, userId);
        return updated.Status == "succeeded" ? await delivery.DeliverAsync(updated, userId, bill.Id) : null;
    }

    public async Task<PaymentOrder> CapturePaymentAsync(string paymentIntentId, ulong userId)
    {
        var payment = await gateway.GetAsync(paymentIntentId);
        var bill = await VerifyAsync(payment, userId);
        if (payment.Status != "succeeded" || string.IsNullOrWhiteSpace(payment.ChargeId))
            throw new InvalidOperationException("Payment has not succeeded.");
        return await delivery.DeliverAsync(payment, userId, bill.Id);
    }

    private async Task<Bill> VerifyAsync(StripePayment payment, ulong userId)
    {
        if (payment.UserId != userId.ToString() || !ulong.TryParse(payment.BillId, out var billId))
            throw new UnauthorizedAccessException("Payment intent does not belong to this user.");
        var bill = await bills.GetByIdAsync(billId);
        if (bill == null || bill.UserId != userId)
            throw new UnauthorizedAccessException("Bill does not belong to this user.");
        if (bill.Currency != "EUR" || payment.Currency != bill.Currency ||
            payment.AmountCents != EuroMoney.ExactBillCents(bill.TotalAmount))
            throw new InvalidOperationException("Payment amount or currency does not match the bill.");
        return bill;
    }
}

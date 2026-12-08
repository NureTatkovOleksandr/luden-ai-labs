namespace Application.Abstractions.Interfaces.Services;

public sealed record StripePayment(string Id, string ClientSecret, string Status, long AmountCents,
    string Currency, string? UserId, string? BillId, string? ChargeId, DateTime CreatedAt);

public interface IStripePaymentGateway
{
    Task<StripePayment> CreateAsync(long amountCents, string currency, ulong userId, ulong billId);
    Task<StripePayment> GetAsync(string intentId);
    Task<StripePayment> ConfirmAsync(string intentId, string? paymentMethod);
    Task<StripePayment> CancelAsync(string intentId);
}

public interface IConfirmedPaymentDelivery
{
    Task<Entities.Models.PaymentOrder> DeliverAsync(StripePayment payment, ulong userId, ulong billId);
}

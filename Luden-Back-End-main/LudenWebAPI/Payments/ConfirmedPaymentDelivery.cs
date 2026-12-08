using System.Security.Cryptography;
using Application.Abstractions.Interfaces.Repository;
using Application.Abstractions.Interfaces.Services;
using Application.Pricing;
using Entities.Enums;
using Entities.Models;
using Infrastructure.FirebaseDatabase;

namespace LudenWebAPI.Payments;

// Serializes delivery in this process. The durable preliminary PaymentOrder lets a
// later request resume after a failed Firebase PATCH or a process restart.
public sealed class ConfirmedPaymentDelivery(
    IBillRepository bills,
    IPaymentRepository payments,
    IGenericRepository<BillItem> billItems,
    IGenericRepository<License> licenses,
    IGenericRepository<Product> products,
    IUserService users,
    FirebaseRepository firebase) : IConfirmedPaymentDelivery
{
    private static readonly SemaphoreSlim Gate = new(1, 1);

    public async Task<PaymentOrder> DeliverAsync(StripePayment payment, ulong userId, ulong billId)
    {
        if (payment.Status != "succeeded" || string.IsNullOrWhiteSpace(payment.ChargeId))
            throw new InvalidOperationException("A successful provider charge is required.");

        await Gate.WaitAsync();
        try
        {
            var bill = await bills.GetByIdAsync(billId);
            if (bill == null || bill.UserId != userId || bill.Currency != "EUR" ||
                payment.Currency != bill.Currency || payment.AmountCents != EuroMoney.ExactBillCents(bill.TotalAmount))
                throw new InvalidOperationException("The confirmed payment does not match the bill.");
            if (bill.Status is not (BillStatus.Pending or BillStatus.Paid))
                throw new InvalidOperationException("The bill cannot be delivered.");

            var items = (await billItems.GetAllAsync()).Where(item => item.BillId == billId).ToList();
            if (items.Count == 0 || items.Any(item => item.Quantity <= 0))
                throw new InvalidOperationException("The bill has no valid items.");
            if (items.Sum(item => checked(EuroMoney.ToCents(item.PriceAtPurchase) * item.Quantity)) != payment.AmountCents)
                throw new InvalidOperationException("Bill items do not match the confirmed amount.");

            var order = (await payments.GetAllAsync()).SingleOrDefault(p => p.ProviderTransactionId == payment.ChargeId);
            if (order != null && (order.BillId != billId || order.UserId != userId ||
                order.AmountInMinorUnits != payment.AmountCents || order.Currency != payment.Currency))
                throw new InvalidOperationException("The charge is bound to another bill.");
            if (order == null)
            {
                order = new PaymentOrder
                {
                    ProviderTransactionId = payment.ChargeId,
                    Provider = "Stripe",
                    Success = false,
                    AmountInMinorUnits = payment.AmountCents,
                    Currency = payment.Currency,
                    CreatedAt = payment.CreatedAt,
                    UserId = userId,
                    BillId = billId
                };
                // Persist the provider result before local delivery. If PATCH fails,
                // this receipt remains and the next complete request reuses it.
                await payments.AddAsync(order);
            }

            var existing = (await licenses.GetAllAsync()).Where(l => items.Any(i => i.Id == l.BillItemId)).ToList();
            if (bill.Status == BillStatus.Paid && order.DeliveredAt != default &&
                items.All(item => existing.Count(l => l.BillItemId == item.Id) == item.Quantity))
                return order;

            var now = DateTime.UtcNow;
            var updates = new Dictionary<string, object>();
            var allocated = new HashSet<ulong>();
            var touchedProducts = new Dictionary<ulong, Product>();
            foreach (var item in items)
            {
                if (!touchedProducts.TryGetValue(item.ProductId, out var product))
                {
                    product = await products.GetByIdAsync(item.ProductId)
                        ?? throw new InvalidOperationException("Purchased product is unavailable.");
                    touchedProducts[item.ProductId] = product;
                }
                var alreadyDelivered = existing.Count(l => l.BillItemId == item.Id);
                if (alreadyDelivered > item.Quantity)
                    throw new InvalidOperationException("The bill has excess licenses and needs review.");
                for (var n = alreadyDelivered; n < item.Quantity; n++)
                {
                    var license = new License
                    {
                        Id = await AllocateLicenseIdAsync(allocated), ProductId = item.ProductId,
                        BillItemId = item.Id, LicenseKey = Guid.NewGuid().ToString("N").ToUpperInvariant(),
                        Status = "Active", CreatedAt = now, UpdatedAt = now
                    };
                    updates[$"licenses/{license.Id}"] = license;
                }
                if (bill.Status == BillStatus.Pending)
                {
                    product.SalesCount += item.Quantity;
                    updates[$"products/{product.Id}"] = product;
                }
            }

            if (bill.Status == BillStatus.Pending)
            {
                var user = await users.GetByIdAsync(userId)
                    ?? throw new InvalidOperationException("Buyer is unavailable.");
                user.BonusPoints += checked((int)Math.Floor(bill.TotalAmount / 0.022m * 0.1m));
                updates[$"users/{user.Id}"] = user;
            }
            bill.Status = BillStatus.Paid;
            bill.UpdatedAt = now;
            order.Success = true;
            order.DeliveredAt = now;
            updates[$"bills/{bill.Id}"] = bill;
            updates[$"paymentorders/{order.Id}"] = order;

            var result = await firebase.PatchAsync("", updates, new SilentListener());
            if (!result.IsSuccess) throw new IOException("Confirmed payment delivery could not be saved.");
            return order;
        }
        finally { Gate.Release(); }
    }

    private async Task<ulong> AllocateLicenseIdAsync(HashSet<ulong> allocated)
    {
        for (var attempt = 0; attempt < 100; attempt++)
        {
            var candidate = (ulong)DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() * 1000UL
                + (ulong)RandomNumberGenerator.GetInt32(1000);
            if (allocated.Add(candidate) && await licenses.GetByIdAsync(candidate) == null)
                return candidate;
        }
        throw new IOException("Could not allocate a license identifier.");
    }

    private sealed class SilentListener : IFirebaseListener
    {
        public void OnSuccess(string message) { }
        public void OnError(string reason) { }
        public void OnDataSnapshot<T>(T data) { }
    }
}

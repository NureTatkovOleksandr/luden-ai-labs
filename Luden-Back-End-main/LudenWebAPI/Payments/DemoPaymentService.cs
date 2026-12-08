using System.Collections.Concurrent;
using System.Security.Cryptography;
using Application.Abstractions.Interfaces.Repository;
using Application.Abstractions.Interfaces.Services;
using Entities.Enums;
using Entities.Models;
using Application.Pricing;
using Infrastructure.FirebaseDatabase;

namespace LudenWebAPI.Payments;

// Development-only state. A process restart intentionally loses unfinished demo intents.
public sealed class DemoPaymentState
{
    internal ConcurrentDictionary<string, DemoIntent> Intents { get; } = new();
    internal SemaphoreSlim Gate { get; } = new(1, 1);
}

internal sealed class DemoIntent(ulong userId, ulong billId)
{
    public ulong UserId { get; } = userId;
    public ulong BillId { get; } = billId;
    public string Status { get; set; } = "ready";
    public PaymentOrder? CompletedOrder { get; set; }
}

public sealed class DemoPaymentService(
    DemoPaymentState state,
    IBillRepository bills,
    IGenericRepository<BillItem> billItems,
    IPaymentRepository payments,
    IGenericRepository<License> licenses,
    FirebaseRepository firebase,
    IConfiguration configuration) : IStripeService
{
    public async Task<string> CreatePaymentIntentAsync(ulong userId, ulong billId)
    {
        var bill = await bills.GetByIdAsync(billId);
        if (bill == null || bill.UserId != userId) throw new UnauthorizedAccessException("Bill does not belong to this user.");
        if (bill.Status != BillStatus.Pending || bill.TotalAmount <= 0 || bill.Currency != "EUR")
            throw new InvalidOperationException("Bill is not payable in EUR.");
        if (!(await billItems.GetAllAsync()).Any(item => item.BillId == billId))
            throw new InvalidOperationException("Bill has no items.");

        var intentId = $"demo_{Guid.NewGuid():N}";
        state.Intents[intentId] = new DemoIntent(userId, billId);
        return intentId;
    }

    public async Task<PaymentOrder?> UpdatePaymentStatusAsync(ulong userId, string paymentIntentId, string paymentMethod, string action)
    {
        if (string.Equals(action, "confirm", StringComparison.OrdinalIgnoreCase))
            return await CapturePaymentAsync(paymentIntentId, userId);

        await state.Gate.WaitAsync();
        try
        {
            var intent = GetOwnedIntent(paymentIntentId, userId);
            if (intent.CompletedOrder != null) throw new InvalidOperationException("Payment is already complete.");
            if (string.Equals(action, "decline", StringComparison.OrdinalIgnoreCase)) intent.Status = "declined";
            else if (string.Equals(action, "cancel", StringComparison.OrdinalIgnoreCase)) intent.Status = "cancelled";
            else throw new InvalidOperationException("Unsupported demo payment action.");
            return null;
        }
        finally { state.Gate.Release(); }
    }

    public async Task<PaymentOrder> CapturePaymentAsync(string paymentIntentId, ulong userId)
    {
        await state.Gate.WaitAsync();
        try
        {
            var intent = GetOwnedIntent(paymentIntentId, userId);
            if (intent.CompletedOrder != null) return intent.CompletedOrder;
            if (intent.Status != "ready") throw new InvalidOperationException($"Demo payment {intent.Status}.");

            var bill = await bills.GetByIdAsync(intent.BillId);
            if (bill == null || bill.UserId != userId || bill.Status != BillStatus.Pending || bill.Currency != "EUR")
                throw new InvalidOperationException("Bill is not payable.");
            var purchasedItems = (await billItems.GetAllAsync()).Where(item => item.BillId == bill.Id).ToList();
            if (purchasedItems.Count == 0) throw new InvalidOperationException("Bill has no items.");
            if (purchasedItems.Any(item => item.Quantity <= 0) ||
                purchasedItems.Sum(item => checked(EuroMoney.ToCents(item.PriceAtPurchase) * item.Quantity)) != EuroMoney.ExactBillCents(bill.TotalAmount))
                throw new InvalidOperationException("Bill items do not match the payable amount.");

            var delay = Math.Clamp(configuration.GetValue<int>("Payment:DemoDelayMs"), 0, 5000);
            if (delay > 0) await Task.Delay(delay);

            var now = DateTime.UtcNow;
            var order = new PaymentOrder
            {
                ProviderTransactionId = paymentIntentId,
                Provider = "Demo",
                Success = true,
                AmountInMinorUnits = EuroMoney.ExactBillCents(bill.TotalAmount),
                Currency = bill.Currency,
                CreatedAt = now,
                DeliveredAt = now,
                UserId = userId
            };
            var allocated = new HashSet<ulong>();
            order.Id = await AllocateIdAsync(payments, allocated);
            bill.Status = BillStatus.Paid;
            bill.UpdatedAt = now;
            var updates = new Dictionary<string, object>
            {
                [$"bills/{bill.Id}"] = bill,
                [$"paymentorders/{order.Id}"] = order
            };
            foreach (var item in purchasedItems)
            {
                for (var number = 0; number < item.Quantity; number++)
                {
                    var license = new License
                    {
                        Id = await AllocateIdAsync(licenses, allocated),
                        ProductId = item.ProductId,
                        BillItemId = item.Id,
                        LicenseKey = Guid.NewGuid().ToString("N").ToUpperInvariant(),
                        Status = "Active",
                        CreatedAt = now,
                        UpdatedAt = now
                    };
                    updates[$"licenses/{license.Id}"] = license;
                }
            }

            var result = await firebase.PatchAsync("", updates, new SilentListener());
            if (!result.IsSuccess) throw new IOException("Demo payment could not be saved.");
            intent.CompletedOrder = order;
            intent.Status = "paid";
            return order;
        }
        finally { state.Gate.Release(); }
    }

    private DemoIntent GetOwnedIntent(string id, ulong userId)
    {
        if (!state.Intents.TryGetValue(id, out var intent) || intent.UserId != userId)
            throw new UnauthorizedAccessException("Payment intent does not belong to this user.");
        return intent;
    }

    private static async Task<ulong> AllocateIdAsync<T>(IGenericRepository<T> repository, HashSet<ulong> allocated)
        where T : class, IEntity
    {
        for (var attempt = 0; attempt < 100; attempt++)
        {
            var candidate = (ulong)DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() * 1000UL
                + (ulong)RandomNumberGenerator.GetInt32(1000);
            if (allocated.Add(candidate) && await repository.GetByIdAsync(candidate) == null) return candidate;
        }
        throw new IOException("Unable to allocate a demo payment identifier.");
    }

    private sealed class SilentListener : IFirebaseListener
    {
        public void OnSuccess(string message) { }
        public void OnError(string reason) { }
        public void OnDataSnapshot<T>(T data) { }
    }
}

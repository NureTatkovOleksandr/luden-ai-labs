using System.Collections.Concurrent;
using Application.Abstractions.Interfaces.Services;

namespace LudenWebAPI.Payments;

// Development-only stand-in for the provider boundary; no network or charge occurs.
public sealed class StripeStubGateway : IStripePaymentGateway
{
    private readonly ConcurrentDictionary<string, StripePayment> intents = new();

    public Task<StripePayment> CreateAsync(long amountCents, string currency, ulong userId, ulong billId)
    {
        var id = $"pi_stub_{amountCents}_{Guid.NewGuid():N}";
        var payment = new StripePayment(id, id, "requires_confirmation", amountCents,
            currency, userId.ToString(), billId.ToString(), null, DateTime.UtcNow);
        intents[id] = payment;
        return Task.FromResult(payment);
    }

    public Task<StripePayment> GetAsync(string intentId) => Task.FromResult(Find(intentId));

    public Task<StripePayment> ConfirmAsync(string intentId, string? paymentMethod)
    {
        var current = Find(intentId);
        if (current.Status == "canceled") throw new InvalidOperationException("Intent was canceled.");
        if (paymentMethod == "decline") return Task.FromResult(intents[intentId] = current with { Status = "requires_payment_method" });
        return Task.FromResult(intents[intentId] = current with
        {
            Status = "succeeded", ChargeId = $"ch_{intentId}"
        });
    }

    public Task<StripePayment> CancelAsync(string intentId)
    {
        var current = Find(intentId);
        if (current.Status == "succeeded") throw new InvalidOperationException("Completed payment cannot be canceled.");
        return Task.FromResult(intents[intentId] = current with { Status = "canceled" });
    }

    private StripePayment Find(string id) => intents.TryGetValue(id, out var payment)
        ? payment : throw new InvalidOperationException("Payment intent was not found.");
}

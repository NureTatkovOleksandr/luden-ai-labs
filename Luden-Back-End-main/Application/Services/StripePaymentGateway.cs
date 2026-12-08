using Application.Abstractions.Interfaces.Services;
using Entities.Config;
using Stripe;

namespace Application.Services;

public sealed class StripePaymentGateway(Config config) : IStripePaymentGateway
{
    private readonly PaymentIntentService intents = new();

    private void Configure() => StripeConfiguration.ApiKey = config.StripeOptions.Secret;

    public async Task<StripePayment> CreateAsync(long amountCents, string currency, ulong userId, ulong billId)
    {
        Configure();
        var intent = await intents.CreateAsync(new PaymentIntentCreateOptions
        {
            Amount = amountCents,
            Currency = currency.ToLowerInvariant(),
            Metadata = new Dictionary<string, string>
            {
                ["user_id"] = userId.ToString(),
                ["bill_id"] = billId.ToString()
            }
        });
        return await MapAsync(intent);
    }

    public async Task<StripePayment> GetAsync(string intentId)
    {
        Configure();
        return await MapAsync(await intents.GetAsync(intentId));
    }

    public async Task<StripePayment> ConfirmAsync(string intentId, string? paymentMethod)
    {
        Configure();
        if (!string.IsNullOrWhiteSpace(paymentMethod))
            await intents.UpdateAsync(intentId, new PaymentIntentUpdateOptions { PaymentMethod = paymentMethod });
        return await MapAsync(await intents.ConfirmAsync(intentId, new PaymentIntentConfirmOptions()));
    }

    public async Task<StripePayment> CancelAsync(string intentId)
    {
        Configure();
        return await MapAsync(await intents.CancelAsync(intentId));
    }

    private static async Task<StripePayment> MapAsync(PaymentIntent intent)
    {
        var charge = intent.Status == "succeeded"
            ? (await new ChargeService().ListAsync(new ChargeListOptions { PaymentIntent = intent.Id }))
                .FirstOrDefault(candidate => candidate.Status == "succeeded")
            : null;
        if (intent.Status == "succeeded" && (charge == null || charge.Amount != intent.Amount ||
            !string.Equals(charge.Currency, intent.Currency, StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Stripe charge does not match the payment intent.");
        return new StripePayment(intent.Id, intent.ClientSecret ?? string.Empty, intent.Status, intent.Amount,
            intent.Currency.ToUpperInvariant(), intent.Metadata?.GetValueOrDefault("user_id"),
            intent.Metadata?.GetValueOrDefault("bill_id"), charge?.Id,
            charge?.Created.ToUniversalTime() ?? intent.Created.ToUniversalTime());
    }
}

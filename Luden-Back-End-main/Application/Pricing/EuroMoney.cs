namespace Application.Pricing;

public static class EuroMoney
{
    public static long ToCents(decimal amount)
    {
        if (amount <= 0) throw new InvalidOperationException("Price must be positive.");
        return checked((long)decimal.Round(amount * 100m, 0, MidpointRounding.AwayFromZero));
    }

    public static decimal FromCents(long cents) => cents / 100m;

    public static long ExactBillCents(decimal amount)
    {
        var cents = ToCents(amount);
        if (FromCents(cents) != amount)
            throw new InvalidOperationException("The saved bill has unsupported fractional cents. Create a new bill.");
        return cents;
    }
}

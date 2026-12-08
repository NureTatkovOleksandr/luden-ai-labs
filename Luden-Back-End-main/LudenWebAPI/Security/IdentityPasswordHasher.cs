using System.Security.Cryptography;
using System.Text;
using Application.Abstractions.Interfaces;
using Entities.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace LudenWebAPI.Security;

public sealed class IdentityPasswordHasher : IPasswordHasher
{
    private readonly PasswordHasher<User> _hasher = new(Options.Create(new PasswordHasherOptions
    {
        CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3,
        IterationCount = 210_000
    }));

    public string Hash(string password) => _hasher.HashPassword(new User(), password);

    public PasswordCheckResult Verify(string password, string storedHash)
    {
        if (storedHash.Length == 64)
        {
            try
            {
                var legacy = Convert.FromHexString(storedHash);
                var supplied = SHA256.HashData(Encoding.UTF8.GetBytes(password));
                return CryptographicOperations.FixedTimeEquals(legacy, supplied)
                    ? PasswordCheckResult.SuccessRehashNeeded
                    : PasswordCheckResult.Failed;
            }
            catch (FormatException)
            {
                return PasswordCheckResult.Failed;
            }
        }

        try
        {
            return _hasher.VerifyHashedPassword(new User(), storedHash, password) switch
            {
                PasswordVerificationResult.Success => PasswordCheckResult.Success,
                PasswordVerificationResult.SuccessRehashNeeded => PasswordCheckResult.SuccessRehashNeeded,
                _ => PasswordCheckResult.Failed
            };
        }
        catch (FormatException)
        {
            return PasswordCheckResult.Failed;
        }
    }
}

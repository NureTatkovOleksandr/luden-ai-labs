namespace Application.Abstractions.Interfaces
{
    public interface IPasswordHasher
    {
        string Hash(string password);
        PasswordCheckResult Verify(string password, string storedHash);
    }

    public enum PasswordCheckResult
    {
        Failed,
        Success,
        SuccessRehashNeeded
    }
}

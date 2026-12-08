namespace Infrastructure.FirebaseDatabase.Tests;

public class FirebaseEntryPoint
{
    //тестовая чистая точка входа для теста файрбазе
    public static async Task Main(string[] args)
    {
        var configuration = new Microsoft.Extensions.Configuration.ConfigurationBuilder();
        Microsoft.Extensions.Configuration.EnvironmentVariablesExtensions.AddEnvironmentVariables(configuration);
        var demo = new DemoFirebaseTest(new FirebaseRepository(new FirebaseService(configuration.Build())));
        await demo.RunDemoAsync();
    }
}

using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;

namespace Infrastructure.FirebaseDatabase;

//класс для общения с бдшкой напрямую
public class FirebaseService
{
    private readonly string _databaseUrl;
    private readonly string _queryString;
    private readonly HttpClient _httpClient;

    public FirebaseService(IConfiguration configuration)
    {
        _databaseUrl = configuration["Firebase:DatabaseUrl"]?.TrimEnd('/')
            ?? throw new InvalidOperationException("Configure Firebase:DatabaseUrl.");
        var parameters = new List<string>();
        if (configuration["Firebase:Namespace"] is { Length: > 0 } databaseNamespace)
            parameters.Add($"ns={Uri.EscapeDataString(databaseNamespace)}");
        if (configuration["Firebase:SecretToken"] is { Length: > 0 } secretToken)
            parameters.Add($"auth={Uri.EscapeDataString(secretToken)}");
        _queryString = parameters.Count == 0 ? "" : $"?{string.Join("&", parameters)}";

        _httpClient = new HttpClient();
    }

    //главный метод для контакта с бдшкой
    public async Task<FirebaseResult> SendAsync(string path, HttpMethod method, object? data = null)
    {
        using var request = new HttpRequestMessage(method, $"{_databaseUrl}/{path}.json{_queryString}");
        if (data != null)
            request.Content = new StringContent(JsonSerializer.Serialize(data, JsonOptions.Default), Encoding.UTF8, "application/json");

        try
        {
            using var response = await _httpClient.SendAsync(request);
            var json = await response.Content.ReadAsStringAsync(); //ждем результатов

            return new FirebaseResult //возвращаем результат куда надо
            {
                IsSuccess = response.IsSuccessStatusCode,
                Message = response.IsSuccessStatusCode ? "Success" : $"Error {response.StatusCode}",
                RawJson = json
            };
        }
        catch (Exception ex)
        {
            return new FirebaseResult { IsSuccess = false, Message = ex.Message };
        }
    }

    public async Task<FirebaseResult> GetAsync(string path)
    {
        return await SendAsync(path, HttpMethod.Get);
    }

    public async Task<FirebaseResult> PostAsync(string path, object data)
    {
        return await SendAsync(path, HttpMethod.Post, data);
    }

    public async Task<FirebaseResult> PutAsync(string path, object data)
    {
        return await SendAsync(path, HttpMethod.Put, data);
    }

    public async Task<FirebaseResult> PatchAsync(string path, object data)
    {
        return await SendAsync(path, HttpMethod.Patch, data);
    }

    public async Task<FirebaseResult> DeleteAsync(string path)
    {
        return await SendAsync(path, HttpMethod.Delete);
    }

}

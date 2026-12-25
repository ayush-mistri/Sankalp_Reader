using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using SankalpReader.Api.Common.Configuration;

namespace SankalpReader.Api.Modules.Billing;

public sealed record RazorpayOrderResult(string Id, int AmountPaise, string Currency);

public sealed class RazorpayService
{
    private static readonly Uri OrdersEndpoint = new("https://api.razorpay.com/v1/orders");

    private readonly HttpClient _http;
    private readonly RazorpayOptions _options;

    public RazorpayService(HttpClient http, IOptions<RazorpayOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public bool IsConfigured => _options.IsConfigured;
    public string KeyId => _options.KeyId;

    public async Task<RazorpayOrderResult> CreateOrderAsync(
        int amountInr,
        Guid localOrderId,
        string plan,
        string payerEmail,
        CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("Razorpay is not configured.");
        }

        var amountPaise = checked(amountInr * 100);
        var payload = new
        {
            amount = amountPaise,
            currency = "INR",
            receipt = localOrderId.ToString("N"),
            notes = new
            {
                localOrderId = localOrderId.ToString(),
                plan,
                payerEmail
            }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, OrdersEndpoint);
        var credentials = Convert.ToBase64String(
            Encoding.UTF8.GetBytes($"{_options.KeyId}:{_options.KeySecret}"));
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
        request.Content = new StringContent(
            JsonSerializer.Serialize(payload),
            Encoding.UTF8,
            "application/json");

        using var response = await _http.SendAsync(request, cancellationToken);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Razorpay order creation failed ({(int)response.StatusCode}): {body}");
        }

        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;
        var id = root.GetProperty("id").GetString()
            ?? throw new InvalidOperationException("Razorpay response did not include an order id.");
        var returnedAmount = root.TryGetProperty("amount", out var amtEl) ? amtEl.GetInt32() : amountPaise;
        var currency = root.TryGetProperty("currency", out var curEl) ? curEl.GetString() ?? "INR" : "INR";

        return new RazorpayOrderResult(id, returnedAmount, currency);
    }

    public bool VerifyPaymentSignature(
        string razorpayOrderId,
        string razorpayPaymentId,
        string razorpaySignature)
    {
        if (!_options.IsConfigured ||
            string.IsNullOrWhiteSpace(razorpayOrderId) ||
            string.IsNullOrWhiteSpace(razorpayPaymentId) ||
            string.IsNullOrWhiteSpace(razorpaySignature))
        {
            return false;
        }

        var message = $"{razorpayOrderId}|{razorpayPaymentId}";
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_options.KeySecret));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(message));
        var expectedHex = Convert.ToHexString(hash).ToLowerInvariant();
        var providedHex = razorpaySignature.Trim().ToLowerInvariant();

        if (expectedHex.Length != providedHex.Length)
        {
            return false;
        }

        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(expectedHex),
            Encoding.UTF8.GetBytes(providedHex));
    }
}

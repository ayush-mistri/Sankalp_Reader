namespace SankalpReader.Api.Infrastructure.Persistence.Entities;

public sealed class PaymentOrder
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid SessionId { get; set; }
    public string Plan { get; set; } = string.Empty;
    public string Currency { get; set; } = "INR";
    public int AmountInr { get; set; }
    public int AmountUsdCents { get; set; }
    public string? CouponCode { get; set; }
    public string PayerEmail { get; set; } = string.Empty;
    public string Status { get; set; } = "OrderVerifiedAwaitingGateway";
    public string? GatewayOrderId { get; set; }
    public string? GatewayPaymentId { get; set; }
    public string? GatewaySignature { get; set; }
    public DateTimeOffset? PaidAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }

    public User User { get; set; } = null!;
}

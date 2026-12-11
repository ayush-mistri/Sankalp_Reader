namespace SankalpReader.Api.Common.Configuration;

public sealed class PlanLimitsOptions
{
    public const string SectionName = "PlanLimits";

    public PlanTierLimits Free { get; set; } = new()
    {
        MaxStorageBytes = 100L * 1024 * 1024,   // 100 MB
        MaxFileSizeBytes = 25L * 1024 * 1024,   // 25 MB
        MaxFlashcardDecks = 3
    };

    public PlanTierLimits Premium { get; set; } = new()
    {
        MaxStorageBytes = 5L * 1024 * 1024 * 1024, // 5 GB
        MaxFileSizeBytes = 50L * 1024 * 1024,      // 50 MB
        MaxFlashcardDecks = -1                     // Unlimited
    };

    public PlanTierLimits GetForPlan(string plan) =>
        string.Equals(plan, "Premium", StringComparison.OrdinalIgnoreCase) ? Premium : Free;
}

public sealed class PlanTierLimits
{
    public long MaxStorageBytes { get; set; }
    public long MaxFileSizeBytes { get; set; }
    public int MaxFlashcardDecks { get; set; }
}

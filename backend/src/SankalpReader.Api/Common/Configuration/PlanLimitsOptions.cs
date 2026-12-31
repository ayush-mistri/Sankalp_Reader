namespace SankalpReader.Api.Common.Configuration;

public sealed class PlanLimitsOptions
{
    public const string SectionName = "PlanLimits";

    public int FreeTrialDays { get; set; } = 7;

    public PlanTierLimits Free { get; set; } = new()
    {
        MaxStorageBytes = 50L * 1024 * 1024,    // 50 MB (Forever Free vault)
        MaxFileSizeBytes = 20L * 1024 * 1024,   // 20 MB max per file
        MaxFlashcardDecks = 3
    };

    public PlanTierLimits Premium { get; set; } = new()
    {
        MaxStorageBytes = 5L * 1024 * 1024 * 1024, // 5 GB
        MaxFileSizeBytes = 0,                      // Unlimited per-file (bounded by MaxStorageBytes)
        MaxFlashcardDecks = -1                     // Unlimited
    };

    public PlanTierLimits GetForPlan(string plan) =>
        string.Equals(plan, "Premium", StringComparison.OrdinalIgnoreCase) ? Premium : Free;

    public bool IsTrialActive(string plan, DateTimeOffset createdAtUtc, bool isAdmin = false) =>
        !isAdmin
        && !string.Equals(plan, "Premium", StringComparison.OrdinalIgnoreCase)
        && DateTimeOffset.UtcNow <= createdAtUtc.AddDays(FreeTrialDays);

    public bool HasFullAccess(string plan, DateTimeOffset createdAtUtc, bool isAdmin = false) =>
        isAdmin
        || string.Equals(plan, "Premium", StringComparison.OrdinalIgnoreCase)
        || DateTimeOffset.UtcNow <= createdAtUtc.AddDays(FreeTrialDays);

    public PlanTierLimits GetEffectiveLimits(string plan, DateTimeOffset createdAtUtc, bool isAdmin = false) =>
        isAdmin || string.Equals(plan, "Premium", StringComparison.OrdinalIgnoreCase) ? Premium : Free;
}

public sealed class PlanTierLimits
{
    public long MaxStorageBytes { get; set; }
    public long MaxFileSizeBytes { get; set; }
    public int MaxFlashcardDecks { get; set; }
}

using Microsoft.EntityFrameworkCore;
using SankalpReader.Api.Infrastructure.Persistence.Entities;

namespace SankalpReader.Api.Infrastructure.Persistence;

public sealed class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<UserExternalLogin> UserExternalLogins => Set<UserExternalLogin>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PaymentOrder> PaymentOrders => Set<PaymentOrder>();
    public DbSet<Book> Books => Set<Book>();
    public DbSet<Highlight> Highlights => Set<Highlight>();
    public DbSet<UserWorkspaceState> UserWorkspaceStates => Set<UserWorkspaceState>();
    public DbSet<SupportSuggestion> SupportSuggestions => Set<SupportSuggestion>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("Users");
            entity.HasKey(u => u.Id);
            entity.Property(u => u.Email).IsRequired().HasMaxLength(320);
            entity.HasIndex(u => u.Email).IsUnique();
            entity.Property(u => u.PasswordHash).HasMaxLength(512);
            entity.Property(u => u.FullName).IsRequired().HasMaxLength(150);
            entity.Property(u => u.AvatarUrl).HasMaxLength(512);
            entity.Property(u => u.Plan).IsRequired().HasMaxLength(32);
            entity.Property(u => u.EmailVerificationTokenHash).HasMaxLength(128);
            entity.HasIndex(u => u.EmailVerificationTokenHash);
            entity.Property(u => u.LastLoginIp).HasMaxLength(64);
            entity.Property(u => u.LastLoginUserAgent).HasMaxLength(256);
        });

        modelBuilder.Entity<UserExternalLogin>(entity =>
        {
            entity.ToTable("UserExternalLogins");
            entity.HasKey(el => el.Id);
            entity.Property(el => el.Provider).IsRequired().HasMaxLength(32);
            entity.Property(el => el.ProviderUserId).IsRequired().HasMaxLength(256);
            entity.Property(el => el.ProviderEmail).HasMaxLength(320);
            entity.HasIndex(el => new { el.Provider, el.ProviderUserId }).IsUnique();
            entity.HasIndex(el => el.UserId);
            entity.HasOne(el => el.User)
                  .WithMany(u => u.ExternalLogins)
                  .HasForeignKey(el => el.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.ToTable("RefreshTokens");
            entity.HasKey(rt => rt.Id);
            entity.Property(rt => rt.TokenHash).IsRequired().HasMaxLength(128);
            entity.Property(rt => rt.DeviceLabel).HasMaxLength(128);
            entity.Property(rt => rt.IpAddress).HasMaxLength(64);
            entity.HasIndex(rt => rt.TokenHash).IsUnique();
            entity.HasIndex(rt => rt.SessionId);
            entity.HasIndex(rt => new { rt.UserId, rt.ExpiresAtUtc });
            entity.HasOne(rt => rt.User)
                  .WithMany(u => u.RefreshTokens)
                  .HasForeignKey(rt => rt.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PaymentOrder>(entity =>
        {
            entity.ToTable("PaymentOrders");
            entity.HasKey(po => po.Id);
            entity.Property(po => po.Plan).IsRequired().HasMaxLength(32);
            entity.Property(po => po.Currency).IsRequired().HasMaxLength(12);
            entity.Property(po => po.CouponCode).HasMaxLength(32);
            entity.Property(po => po.PayerEmail).IsRequired().HasMaxLength(320);
            entity.Property(po => po.Status).IsRequired().HasMaxLength(48);
            entity.Property(po => po.GatewayOrderId).HasMaxLength(128);
            entity.Property(po => po.GatewayPaymentId).HasMaxLength(128);
            entity.Property(po => po.GatewaySignature).HasMaxLength(256);
            entity.HasIndex(po => po.GatewayOrderId);
            entity.HasIndex(po => new { po.UserId, po.CreatedAtUtc });
            entity.HasOne(po => po.User)
                  .WithMany(u => u.PaymentOrders)
                  .HasForeignKey(po => po.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserWorkspaceState>(entity =>
        {
            entity.ToTable("UserWorkspaceStates");
            entity.HasKey(ws => ws.UserId);
            entity.Property(ws => ws.ReadingStatsJson).IsRequired();
            entity.Property(ws => ws.FoldersJson).IsRequired();
            entity.Property(ws => ws.BookMetaJson).IsRequired();
            entity.Property(ws => ws.WordGameJson).IsRequired();
            entity.Property(ws => ws.PreferencesJson).IsRequired();
            entity.HasOne(ws => ws.User)
                  .WithOne()
                  .HasForeignKey<UserWorkspaceState>(ws => ws.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Book>(entity =>
        {
            entity.ToTable("Books");
            entity.HasKey(b => b.Id);
            entity.Property(b => b.Title).IsRequired().HasMaxLength(300);
            entity.Property(b => b.Author).HasMaxLength(200);
            entity.Property(b => b.Format).IsRequired().HasMaxLength(16);
            entity.Property(b => b.MimeType).IsRequired().HasMaxLength(128);
            entity.Property(b => b.OriginalFileName).IsRequired().HasMaxLength(300);
            entity.Property(b => b.R2ObjectKey).IsRequired().HasMaxLength(512);
            entity.HasIndex(b => b.R2ObjectKey).IsUnique();
            entity.Property(b => b.ContentHash).HasMaxLength(128);
            entity.HasIndex(b => new { b.UserId, b.IsDeleted, b.IsUploadConfirmed, b.CreatedAtUtc });
            entity.HasOne(b => b.User)
                  .WithMany(u => u.Books)
                  .HasForeignKey(b => b.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SupportSuggestion>(entity =>
        {
            entity.ToTable("SupportSuggestions");
            entity.HasKey(s => s.Id);
            entity.Property(s => s.SenderEmail).HasMaxLength(320);
            entity.Property(s => s.SenderName).HasMaxLength(150);
            entity.Property(s => s.Category).IsRequired().HasMaxLength(48);
            entity.Property(s => s.Message).IsRequired().HasMaxLength(2000);
            entity.Property(s => s.AttachmentFileName).HasMaxLength(256);
            entity.Property(s => s.Status).IsRequired().HasMaxLength(32);
            entity.HasIndex(s => s.CreatedAtUtc);
        });
    }
}

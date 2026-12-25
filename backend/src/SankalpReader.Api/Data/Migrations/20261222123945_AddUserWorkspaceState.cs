using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SankalpReader.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddUserWorkspaceState : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "UserWorkspaceStates",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReadingStatsJson = table.Column<string>(type: "text", nullable: false),
                    FoldersJson = table.Column<string>(type: "text", nullable: false),
                    BookMetaJson = table.Column<string>(type: "text", nullable: false),
                    WordGameJson = table.Column<string>(type: "text", nullable: false),
                    PreferencesJson = table.Column<string>(type: "text", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserWorkspaceStates", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_UserWorkspaceStates_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "UserWorkspaceStates");
        }
    }
}

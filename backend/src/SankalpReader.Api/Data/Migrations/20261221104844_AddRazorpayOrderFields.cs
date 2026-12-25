using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SankalpReader.Api.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRazorpayOrderFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "GatewayOrderId",
                table: "PaymentOrders",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "GatewayPaymentId",
                table: "PaymentOrders",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "GatewaySignature",
                table: "PaymentOrders",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "PaidAtUtc",
                table: "PaymentOrders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_PaymentOrders_GatewayOrderId",
                table: "PaymentOrders",
                column: "GatewayOrderId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_PaymentOrders_GatewayOrderId",
                table: "PaymentOrders");

            migrationBuilder.DropColumn(
                name: "GatewayOrderId",
                table: "PaymentOrders");

            migrationBuilder.DropColumn(
                name: "GatewayPaymentId",
                table: "PaymentOrders");

            migrationBuilder.DropColumn(
                name: "GatewaySignature",
                table: "PaymentOrders");

            migrationBuilder.DropColumn(
                name: "PaidAtUtc",
                table: "PaymentOrders");
        }
    }
}

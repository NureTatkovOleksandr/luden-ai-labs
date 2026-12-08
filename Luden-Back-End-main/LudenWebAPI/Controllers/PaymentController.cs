// LudenWebAPI/Controllers/PaymentController.cs
using Application.Abstractions.Interfaces.Services;
using LudenWebAPI.Models.Requests;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System;
using System.Security.Claims;
using System.Threading.Tasks;

namespace LudenWebAPI.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PaymentController(IStripeService stripeService) : ControllerBase
    {
        [Authorize]
        [HttpPost("stripe/create")]
        public async Task<IActionResult> CreateStripePayment([FromBody] ulong billId)
        {
            try
            {
                var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier) ?? User.FindFirst("Id");
                if (userIdClaim == null) return Unauthorized("User ID claim not found");
                
                if (!ulong.TryParse(userIdClaim.Value, out ulong userId))
                {
                    return BadRequest("Invalid User ID format in token");
                }

                var paymentIntentId = await stripeService.CreatePaymentIntentAsync(userId, billId);
                return Ok(new { success = true, paymentIntentId });
            }
            catch (UnauthorizedAccessException) { return BadRequest(new { error = "Payment intent is unavailable." }); }
            catch (InvalidOperationException) { return BadRequest(new { error = "The bill cannot be paid." }); }
            catch (Exception) { return StatusCode(503, new { error = "Payment could not be prepared." }); }
        }
        [Authorize]
        [HttpPost("stripe/update-status")]
        public async Task<IActionResult> UpdateStripePayment([FromBody] UpdatePaymentRequest request)
        {
            try
            {
                var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier) ?? User.FindFirst("Id");
                if (!ulong.TryParse(userIdClaim?.Value, out var userId)) return Unauthorized();
                var updated = await stripeService.UpdatePaymentStatusAsync(
                    userId,
                    request.PaymentIntentId,
                    request.PaymentMethod,
                    request.Action
                );

                return Ok(new
                {
                    success = true,
                    status = updated != null ? "succeeded" : "updated",
                    paymentId = updated?.Id
                });
            }
            catch (UnauthorizedAccessException) { return BadRequest(new { error = "Payment intent is unavailable." }); }
            catch (InvalidOperationException) { return BadRequest(new { error = "Payment status cannot be changed." }); }
            catch (Exception) { return StatusCode(503, new { error = "Payment status could not be saved." }); }
        }

        [Authorize]
        [HttpPost("stripe/complete")]
        public async Task<IActionResult> CompleteStripePayment([FromBody] string paymentIntentId)
        {
            try
            {
                ulong userId = ulong.Parse(User.FindFirst("Id")!.Value);
                var paymentOrder = await stripeService.CapturePaymentAsync(paymentIntentId, userId);
                return Ok(new { success = true, paymentId = paymentOrder.Id });
            }
            catch (UnauthorizedAccessException) { return BadRequest(new { error = "Payment intent is unavailable." }); }
            catch (InvalidOperationException) { return BadRequest(new { error = "Payment cannot be completed." }); }
            catch (Exception) { return StatusCode(503, new { error = "Payment could not be completed." }); }
        }
    }
}

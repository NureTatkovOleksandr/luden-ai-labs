namespace Application.DTOs.BillDTOs
{
    public class BillDto
    {
        public ulong Id { get; set; }
        public DateTime CreatedAt { get; set; }
        public decimal TotalAmount { get; set; }
        public string Currency { get; set; } = "EUR";
        public string Status { get; set; }
        public List<BillItemDto> BillItems { get; set; }
    }
}

using Application.Abstractions.Interfaces.Repository;
using Application.Abstractions.Interfaces.Services;
using Application.DTOs.BillDTOs;
using Application.DTOs.ProductDTOs;
using Entities.Enums;
using Entities.Models;
using Application.Pricing;

namespace Application.Services
{
    public class BillService(
        IBillRepository repository, 
        IUserService userService,
        IGenericRepository<BillItem> billItemRepository,
        IGenericRepository<Product> productRepository
        ) : GenericService<Bill>(repository), IBillService
    {
        public async Task<Bill> CreateBillAsync(ulong userId, string currency, int bonusPointsUsed, List<BillItemCreateDto>? items)
        {
            if (items == null || items.Count == 0)
                throw new InvalidOperationException("An order must contain at least one item.");
            if (items.Any(item => item.ProductId == 0 || item.Quantity <= 0 || item.Quantity > 100))
                throw new InvalidOperationException("Every item needs a valid product and a quantity from 1 to 100.");
            if (items.Select(item => item.ProductId).Distinct().Count() != items.Count)
                throw new InvalidOperationException("Duplicate products are not allowed in one order.");
            if (bonusPointsUsed != 0)
                throw new InvalidOperationException("Bonus redemption is unavailable for this checkout.");
            if (!string.Equals(currency, "EUR", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Only EUR checkout is currently supported.");

            var user = await userService.GetByIdAsync(userId);
            if (user == null)
                throw new InvalidOperationException($"User with ID '{userId}' does not exist");

            // Resolve all products and amounts before any write. A rejected item cannot leave a partial bill.
            var resolved = new List<(Product Product, int Quantity)>();
            foreach (var item in items)
            {
                var product = await productRepository.GetByIdAsync(item.ProductId);
                if (product == null)
                    throw new InvalidOperationException($"Product with ID '{item.ProductId}' does not exist.");
                if (product.Price <= 0 || product.Stock < item.Quantity)
                    throw new InvalidOperationException($"Product with ID '{item.ProductId}' is unavailable.");
                resolved.Add((product, item.Quantity));
            }

            // Round each unit once; the same integer cents drive Bill, Demo and Stripe.
            var totalCents = resolved.Sum(item => checked(EuroMoney.ToCents(item.Product.Price) * item.Quantity));
            var totalAmount = EuroMoney.FromCents(totalCents);

            var bill = new Bill
            {
                UserId = user.Id,
                User = user,
                TotalAmount = totalAmount,
                Status = BillStatus.Pending,
                Currency = "EUR",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.Now
            };

            var billItems = new List<BillItem>();
            foreach (var (product, quantity) in resolved)
            {
                var billItem = new BillItem
                {
                    ProductId = product.Id,
                    Quantity = quantity,
                    PriceAtPurchase = EuroMoney.FromCents(EuroMoney.ToCents(product.Price)),
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow,
                    Bill = bill,
                    Product = product
                };
                billItems.Add(billItem);
            }

            await repository.CreateWithItemsAsync(bill, billItems);

            return bill;
        }

        public async Task<IEnumerable<Bill>> GetBillsByUserIdAsync(ulong userId)
        {
            return await repository.GetBillsByUserIdAsync(userId);
        }

        public async Task<BillDto> GetBillDtoByIdAsync(ulong id)
        {
            var bill = await repository.GetByIdAsync(id);
            if (bill == null)
            {
                throw new KeyNotFoundException($"Bill with ID {id} not found");
            }

            return MapToDto(bill);
        }

        public async Task<IEnumerable<BillDto>> GetAllBillDtosAsync()
        {
            var bills = await repository.GetAllAsync();
            return bills.Select(MapToDto);
        }

        public async Task<IEnumerable<BillDto>> GetBillDtosByUserIdAsync(ulong userId)
        {
            var bills = await repository.GetBillsByUserIdAsync(userId);
            
            var billItemsRepo = billItemRepository;
            var allBillItems = await billItemsRepo.GetAllAsync();

            var productsRepo = productRepository;
            var allProducts = await productsRepo.GetAllAsync();

            foreach (var bill in bills)
            {
                bill.BillItems = allBillItems
                    .Where(bi => bi.BillId == bill.Id)
                    .ToList();

                foreach (var billItem in bill.BillItems)
                {
                    billItem.Product = allProducts.FirstOrDefault(p => p.Id == billItem.ProductId);
                }
            }
            
            return bills.Select(MapToDto);
        }

        private BillDto MapToDto(Bill bill)
        {
            return new BillDto
            {
                Id = bill.Id,
                CreatedAt = bill.CreatedAt,
                TotalAmount = bill.TotalAmount,
                Currency = bill.Currency,
                Status = bill.Status.ToString(),
                BillItems = bill.BillItems?.Select(bi => new BillItemDto
                {
                    Id = bi.Id,
                    Quantity = bi.Quantity,
                    Price = bi.PriceAtPurchase,
                    Product = new ProductDto
                    {
                        Id = bi.Product.Id,
                        Name = bi.Product.Name,
                        Description = bi.Product.Description,
                        Price = EuroMoney.FromCents(EuroMoney.ToCents(bi.Product.Price)),
                        Stock = bi.Product.Stock,
                        RegionId = (int?)bi.Product.RegionId,
                        Region = bi.Product.Region,
                        CreatedAt = bi.Product.CreatedAt,
                        UpdatedAt = bi.Product.UpdatedAt
                    },
                    LicenseKeys = bi.Product.Licenses?
                        .Where(l => l.BillItemId == bi.Id)
                        .Select(l => l.LicenseKey)
                        .ToList() ?? new List<string>()
                }).ToList() ?? new List<BillItemDto>()
            };
        }
    }
}

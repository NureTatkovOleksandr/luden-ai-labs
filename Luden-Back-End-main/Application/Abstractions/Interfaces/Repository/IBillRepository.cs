using Entities.Models;

namespace Application.Abstractions.Interfaces.Repository
{
    public interface IBillRepository : IGenericRepository<Bill>
    {
        Task<IEnumerable<Bill>> GetBillsByUserIdAsync(ulong userId);
        Task CreateWithItemsAsync(Bill bill, IReadOnlyList<BillItem> items);
    }
}

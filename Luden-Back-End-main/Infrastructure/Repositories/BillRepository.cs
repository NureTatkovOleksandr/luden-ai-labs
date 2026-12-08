using Application.Abstractions.Interfaces.Repository;
using Entities.Models;
using Infrastructure.FirebaseDatabase;
using System.Security.Cryptography;

namespace Infrastructure.Repositories
{
    public class BillRepository : GenericRepository<Bill>, IBillRepository
    {
        private readonly FirebaseRepository _firebaseRepo;

        public BillRepository(FirebaseRepository firebaseRepo) : base(firebaseRepo)
        {
            _firebaseRepo = firebaseRepo;
        }

        public async Task CreateWithItemsAsync(Bill bill, IReadOnlyList<BillItem> items)
        {
            if (items.Count == 0) throw new ArgumentException("An order needs items.", nameof(items));

            var allocated = new HashSet<ulong>();
            var itemRepository = new GenericRepository<BillItem>(_firebaseRepo);
            bill.Id = await AllocateIdAsync(this, allocated);
            var updates = new Dictionary<string, object> { [$"bills/{bill.Id}"] = bill };
            foreach (var item in items)
            {
                item.Id = await AllocateIdAsync(itemRepository, allocated);
                item.BillId = bill.Id;
                updates[$"billitems/{item.Id}"] = item;
            }

            // Firebase applies a multi-location PATCH as one update. No bill is written
            // before every item has been validated and the complete batch is ready.
            var result = await _firebaseRepo.PatchAsync("", updates, new ConsoleFirebaseListener());
            if (!result.IsSuccess)
                throw new IOException("The order could not be saved.");
        }

        private static async Task<ulong> AllocateIdAsync<T>(IGenericRepository<T> repository, HashSet<ulong> allocated)
            where T : class, IEntity
        {
            for (var attempt = 0; attempt < 100; attempt++)
            {
                // Milliseconds plus a random suffix remain exactly representable in JavaScript.
                var candidate = (ulong)DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() * 1000UL
                    + (ulong)RandomNumberGenerator.GetInt32(1000);
                if (allocated.Add(candidate) && await repository.GetByIdAsync(candidate) == null)
                    return candidate;
            }
            throw new IOException("Unable to allocate an order identifier.");
        }

        public async Task<IEnumerable<Bill>> GetBillsByUserIdAsync(ulong userId)
        {
            var bills = new List<Bill>();

            // Firebase не поддерживает сложные запросы, поэтому фильтруем вручную
            await _firebaseRepo.GetAsync<Dictionary<string, Bill>>(
                "bills",
                new FirebaseConsoleListener<Dictionary<string, Bill>>(data =>
                {
                    if (data != null)
                    {
                        foreach (var b in data.Values)
                        {
                            if (b.UserId == userId)
                                bills.Add(b);
                        }
                    }
                })
            );

            return bills.OrderByDescending(b => b.CreatedAt);
        }
    }

    // 🔹 Утилитарный listener для вывода в консоль (общий)
    public class FirebaseConsoleListener<T> : IFirebaseListener
    {
        private readonly Action<T> _onData;

        public FirebaseConsoleListener(Action<T> onData)
        {
            _onData = onData;
        }

        public void OnSuccess(string message)
        {
            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine($"[Firebase OK] {message}");
            Console.ResetColor();
        }

        public void OnError(string reason)
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine($"[Firebase ERROR] {reason}");
            Console.ResetColor();
        }

        public void OnDataSnapshot<TData>(TData data)
        {
            if (data is T casted)
                _onData(casted);
        }
    }
}

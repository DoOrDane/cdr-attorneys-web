using System.Collections.Concurrent;

namespace CdrAttorneys.Api.Services;

public class AuthLockoutService
{
    private const int MaxFailures = 5;
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);

    private sealed class AttemptState
    {
        public int Count { get; set; }
        public DateTime FirstFailureUtc { get; set; }
        public DateTime? LockedUntilUtc { get; set; }
    }

    private readonly ConcurrentDictionary<string, AttemptState> _attempts = new(StringComparer.OrdinalIgnoreCase);

    public bool IsLockedOut(string key)
    {
        if (!_attempts.TryGetValue(key, out var state)) return false;
        lock (state)
        {
            if (state.LockedUntilUtc.HasValue)
            {
                if (DateTime.UtcNow < state.LockedUntilUtc.Value) return true;
                state.LockedUntilUtc = null;
                state.Count = 0;
            }
            return false;
        }
    }

    /// <returns>True if this failure triggered a new lockout.</returns>
    public bool RecordFailure(string key)
    {
        var state = _attempts.GetOrAdd(key, _ => new AttemptState { FirstFailureUtc = DateTime.UtcNow });
        lock (state)
        {
            var now = DateTime.UtcNow;
            if (now - state.FirstFailureUtc > Window)
            {
                state.Count = 0;
                state.FirstFailureUtc = now;
            }

            state.Count++;
            if (state.Count >= MaxFailures)
            {
                state.LockedUntilUtc = now.Add(LockoutDuration);
                return true;
            }
            return false;
        }
    }

    public void RecordSuccess(string key)
    {
        _attempts.TryRemove(key, out _);
    }
}

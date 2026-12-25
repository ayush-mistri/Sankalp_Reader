namespace SankalpReader.Api.Infrastructure.Email;

public sealed class EmailUsageTracker
{
    private readonly object _lock = new();
    private DateOnly _date = DateOnly.FromDateTime(DateTime.UtcNow);
    private int _sentCount;

    public void RecordSent()
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        lock (_lock)
        {
            if (_date != today)
            {
                _date = today;
                _sentCount = 0;
            }
            _sentCount++;
        }
    }

    public int GetSentToday()
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        lock (_lock)
        {
            if (_date != today)
            {
                _date = today;
                _sentCount = 0;
            }
            return _sentCount;
        }
    }
}

// NTP-like Time Synchronization Utility
const getServerTime = () => {
    return {
        timestamp: Date.now(),
        iso: new Date().toISOString()
    };
};

module.exports = { getServerTime };

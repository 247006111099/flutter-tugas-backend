// In-memory store (simulates a database)
const store = {
  users: [],
  tasks: [],
  refreshTokens: new Set(),
};

module.exports = store;

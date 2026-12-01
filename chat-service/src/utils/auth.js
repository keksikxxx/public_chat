const axios = require('axios');

const verifyToken = async (token) => {
  try {
    const response = await axios.get(`${process.env.AUTH_SERVICE_URL}/api/auth/verify`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return response.data.valid ? response.data.user : null;
  } catch (error) {
    console.error('Token verification error:', error.message);
    return null;
  }
};

module.exports = { verifyToken };

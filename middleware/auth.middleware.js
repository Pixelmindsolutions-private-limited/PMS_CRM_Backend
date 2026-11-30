// const jwt = require('jsonwebtoken');
// const Admin = require('../models/Admin');

// exports.protect = async (req, res, next) => {
//   try {
//     let token;

//     // Get token from header
//     if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
//       token = req.headers.authorization.split(' ')[1];
//     }

//     if (!token) {
//       return res.status(401).json({
//         success: false,
//         message: 'Not authorized'
//       });
//     }

//     // Verify token
//     const decoded = jwt.verify(token, process.env.JWT_SECRET || 'mysecretkey');

//     // Get user
//     req.user = await Admin.findById(decoded.id).select('-password');

//     next();
//   } catch (error) {
//     res.status(401).json({
//       success: false,
//       message: 'Not authorized'
//     });
//   }
// };


const jwt = require('jsonwebtoken');
const { Staff } = require('../models/Staff');
const Admin = require('../models/Admin');

const protect = async (req, res, next) => {
  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1]?.trim();
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token',
      });
    }

    // const decoded = jwt.verify(token, process.env.JWT_SECRET || 'mysecretkey');
    const secrets = [process.env.JWT_SECRET, process.env.JWT_SECRET_OLD].filter(Boolean);
    let decoded;
    let lastErr;
    for (const s of secrets) {
      try {
        decoded = jwt.verify(token, s);
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!decoded) throw lastErr;
    const userId = decoded.id || decoded.adminId;
    const userType = decoded.type || (decoded.adminId ? 'admin' : undefined);

    if (userType === 'staff') {
      const staff = await Staff.findById(userId).select('-password');
      if (!staff) {
        return res
          .status(401)
          .json({ success: false, message: 'Staff not found' });
      }
      req.user = {
        id: staff._id,
        employeeId: staff.employeeId,
        name: staff.employeeName,
        email: staff.email,
        role: staff.role,
        type: 'staff',
      };
    } else if (userType === 'admin') {
      const admin = await Admin.findById(userId).select('-password');
      if (!admin) {
        return res
          .status(401)
          .json({ success: false, message: 'Admin not found' });
      }
      req.user = {
        id: admin._id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        type: 'admin',
      };
    } else {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid user type' });
    }

    next();
  } catch (error) {
    console.error('Auth error:', error);
    return res
      .status(401)
      .json({ success: false, message: 'Not authorized, token failed' });
  }
};

const staffOnly = (req, res, next) => {
  if (req.user.type !== 'staff') {
    return res
      .status(403)
      .json({ success: false, message: 'Access denied. Staff only.' });
  }
  next();
};

const adminOnly = (req, res, next) => {
  if (req.user.type !== 'admin') {
    return res
      .status(403)
      .json({ success: false, message: 'Access denied. Admin only.' });
  }
  next();
};

const superAdminOnly = (req, res, next) => {
  if (req.user.type !== 'admin' || req.user.role !== 'super_admin') {
    return res
      .status(403)
      .json({ success: false, message: 'Access denied. Super admin only.' });
  }
  next();
};

const tenantAdminOnly = (req, res, next) => {
  if (req.user.type !== 'admin' || req.user.role !== 'admin') {
    return res
      .status(403)
      .json({ success: false, message: 'Access denied. Organization admin only.' });
  }
  next();
};

module.exports = {
  protect,
  staffOnly,
  adminOnly,
  superAdminOnly,
  tenantAdminOnly
};
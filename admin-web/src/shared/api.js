const BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'http://localhost:3000/api/v1';

const ACCESS_KEY = 'dawn_admin_access_token';
const REFRESH_KEY = 'dawn_admin_refresh_token';
const USER_KEY = 'dawn_admin_user';

export function getStoredAdminUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAdminSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

async function tryRefreshToken() {
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const json = await res.json();
    const { user, tokens } = json.data || {};
    if (!user || user.role !== 'admin' || !tokens?.accessToken) return false;
    localStorage.setItem(ACCESS_KEY, tokens.accessToken);
    localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return true;
  } catch {
    return false;
  }
}

async function requestJson(endpoint, options = {}, retry = true) {
  const token = localStorage.getItem(ACCESS_KEY);
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (res.status === 401 && retry) {
    const refreshed = await tryRefreshToken();
    if (refreshed) return requestJson(endpoint, options, false);
    clearAdminSession();
    window.dispatchEvent(new Event('dawn-admin-unauthorized'));
    throw new Error('Session expired. Please sign in again.');
  }

  if (res.status === 204) return null;
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }
  return json.data;
}

function normalizeOrder(o) {
  const firstItem = o.items?.[0] || {};
  const addr = o.deliveryAddressSnapshot || {};
  return {
    ...o,
    id: o._id,
    displayId: o.orderNumber,
    placedAt: new Date(o.createdAt).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
    currentStage: o.status,
    customerName: o.customerSnapshot?.name || 'Customer',
    customerPhone: o.customerSnapshot?.phone || '',
    deliveryAddress: [addr.addressLine, addr.city, addr.state, addr.postalCode].filter(Boolean).join(', '),
    productTitle: o.items?.length > 1
      ? `${firstItem.productName} (+${o.items.length - 1} more)`
      : (firstItem.productName || 'Furniture Item'),
    woodSelected: firstItem.customSpecs?.woodMaterial || 'Standard Seasoned Wood',
    customDimensions: firstItem.customSpecs?.dimensions || firstItem.dimensions || 'Standard',
    customFinish: firstItem.customSpecs?.polishFinish || 'Natural Polish',
    customNotes: firstItem.customSpecs?.designNotes || o.deliveryNotes || '',
    totalAmount: Math.round((o.totalPaise || 0) / 100),
    paymentMethod: `${(o.payment?.method || 'cod').toUpperCase()} (${o.payment?.status || 'pending'})`,
    deliveryStaffName: o.deliveryPartnerName || 'Unassigned',
    timeline: (o.statusHistory || []).map((ev) => ({
      stage: ev.toStatus,
      label: ev.note || ev.toStatus,
      time: new Date(ev.changedAt || o.createdAt).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      actor: ev.actorName || ev.actorType,
    })),
  };
}

function normalizeVendor(v) {
  const vp = v.vendorProfile || {};
  return {
    ...v,
    id: v._id,
    businessName: vp.businessName || v.name,
    ownerName: v.name,
    phone: v.mobileNumber,
    location: vp.location || vp.address?.city || 'Tirupati, AP',
    specialty: vp.specialty || vp.businessType || 'Woodcraft',
    kycStatus: vp.kycStatus || 'pending_review',
    isBlocked: v.accountStatus === 'blocked',
    blockReason: v.statusReason,
    payoutFrozen: Boolean(vp.payoutFrozen),
    qualityScore: vp.qualityScore ?? 95,
    rating: vp.rating ?? 4.8,
    commissionRate: vp.commissionRate ?? 15,
    documents: {
      aadhaar: vp.kycDocuments?.aadhaarDoc || 'Not uploaded',
      pan: vp.kycDocuments?.panDoc || vp.panNumber || 'Not uploaded',
      gst: vp.gstNumber || vp.kycDocuments?.gstDoc || 'Not provided',
      workshopPhotos: vp.kycDocuments?.workshopPhoto || 'Pending upload',
    },
  };
}

function normalizeProduct(p) {
  return {
    ...p,
    id: p._id,
    image: p.imageUrl,
    woodSpecies: p.material || 'Seasoned Wood',
    basePrice: p.price,
    discountPrice: p.discountPrice ?? p.price,
    stock: p.stockQuantity,
    status: p.approvalStatus,
    categoryName: p.categoryName || p.category,
  };
}

function normalizeDriver(d) {
  const dp = d.deliveryProfile || {};
  return {
    ...d,
    id: d._id,
    phone: d.mobileNumber,
    vehicle: `${dp.vehicleType || 'Vehicle'} ${dp.vehicleNumber ? `(${dp.vehicleNumber})` : ''}`.trim(),
    capacity: dp.capacity || '500 kg',
    status: dp.isOnline ? 'online' : 'offline',
    rating: dp.rating ?? 4.8,
    coverageRegion: dp.coverageRegion || 'Tirupati & Surrounding Hubs',
  };
}

function normalizeCustomer(c) {
  const addr = c.customerProfile?.addresses?.[0];
  return {
    ...c,
    id: c._id,
    phone: c.mobileNumber,
    status: c.accountStatus,
    city: addr?.city || 'Tirupati',
    address: addr ? `${addr.addressLine}, ${addr.city} - ${addr.postalCode}` : 'No saved address yet',
    ordersCount: c.totalOrders || 0,
    joinedDate: new Date(c.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    walletBalance: c.customerProfile?.rewardPoints || 0,
  };
}

export const api = {
  login: async (identifier, password) => {
    const data = await requestJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }, false);
    if (data.user?.role !== 'admin') {
      throw new Error('This account is not an Admin account. Please use the mobile app.');
    }
    localStorage.setItem(ACCESS_KEY, data.tokens.accessToken);
    localStorage.setItem(REFRESH_KEY, data.tokens.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    return data.user;
  },

  logout: async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    try {
      await requestJson('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }, false);
    } catch {
      // ignore
    }
    clearAdminSession();
  },

  getDashboard: () => requestJson('/admin/dashboard'),

  getOrders: async () => {
    const data = await requestJson('/admin/orders');
    return (data.orders || []).map(normalizeOrder);
  },

  updateOrderStatus: async (orderId, status, note = '') => {
    const data = await requestJson(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    });
    return normalizeOrder(data.order);
  },

  assignDelivery: async (orderId, deliveryPartnerId) => {
    const data = await requestJson(`/admin/orders/${orderId}/assign-delivery`, {
      method: 'POST',
      body: JSON.stringify({ deliveryPartnerId }),
    });
    return normalizeOrder(data.order);
  },

  getVendors: async () => {
    const data = await requestJson('/admin/vendors');
    return (data.vendors || []).map(normalizeVendor);
  },

  updateVendorKyc: async (vendorId, kycStatus, commissionRate) => {
    const body = {};
    if (kycStatus !== undefined) body.kycStatus = kycStatus;
    if (commissionRate !== undefined) body.commissionRate = Number(commissionRate);
    const data = await requestJson(`/admin/vendors/${vendorId}/kyc`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return normalizeVendor(data.vendor);
  },

  blockVendor: async (vendorId, reason, autoDelist = true, freezePayout = true) => {
    const data = await requestJson(`/admin/vendors/${vendorId}/block`, {
      method: 'POST',
      body: JSON.stringify({ reason, autoDelist, freezePayout }),
    });
    return normalizeVendor(data.vendor);
  },

  unblockVendor: async (vendorId, auditNote) => {
    const data = await requestJson(`/admin/vendors/${vendorId}/unblock`, {
      method: 'POST',
      body: JSON.stringify({ auditNote }),
    });
    return normalizeVendor(data.vendor);
  },

  getProducts: async () => {
    const data = await requestJson('/admin/products');
    return (data.products || []).map(normalizeProduct);
  },

  updateProductStatus: async (productId, approvalStatus, extra = {}) => {
    const data = await requestJson(`/admin/products/${productId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ approvalStatus, ...extra }),
    });
    return normalizeProduct(data.product);
  },

  getDeliveryStaff: async () => {
    const data = await requestJson('/admin/delivery-staff');
    return (data.deliveryStaff || []).map(normalizeDriver);
  },

  onboardDriver: async (payload) => {
    const data = await requestJson('/admin/delivery-staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return normalizeDriver(data.driver);
  },

  approveDriver: async (driverId, accountStatus) => {
    const data = await requestJson(`/admin/delivery-staff/${driverId}/approval`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus }),
    });
    return normalizeDriver(data.driver);
  },

  getCustomers: async () => {
    const data = await requestJson('/admin/customers');
    return (data.customers || []).map(normalizeCustomer);
  },

  updateCustomerStatus: async (customerId, status) => {
    const data = await requestJson(`/admin/customers/${customerId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus: status }),
    });
    return normalizeCustomer(data.customer);
  },

  getCategories: async () => {
    const data = await requestJson('/admin/categories');
    return (data.categories || []).map((c) => ({ ...c, id: c._id }));
  },

  createCategory: async (payload) => {
    const data = await requestJson('/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.category;
  },

  deleteCategory: (id) => requestJson(`/admin/categories/${id}`, { method: 'DELETE' }),

  getWoodMaterials: async () => {
    const data = await requestJson('/admin/wood-materials');
    return (data.woodMaterials || []).map((w) => ({ ...w, id: w._id }));
  },

  updateWoodMaterial: async (id, payload) => {
    const data = await requestJson(`/admin/wood-materials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return data.woodMaterial;
  },

  getCoupons: async () => {
    const data = await requestJson('/admin/coupons');
    return (data.coupons || []).map((c) => ({
      ...c,
      id: c._id,
      minOrder: Math.round((c.minOrderPaise || 0) / 100),
      maxDiscount: Math.round((c.maxDiscountPaise || 0) / 100),
      expiry: new Date(c.expiresAt).toLocaleDateString('en-IN'),
    }));
  },

  createCoupon: async (payload) => {
    const data = await requestJson('/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.coupon;
  },

  toggleCoupon: async (id, isActive) => {
    const data = await requestJson(`/admin/coupons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    return data.coupon;
  },

  getBanners: async () => {
    const data = await requestJson('/admin/banners');
    return (data.banners || []).map((b) => ({ ...b, id: b._id }));
  },

  createBanner: async (payload) => {
    const data = await requestJson('/admin/banners', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.banner;
  },

  deleteBanner: (id) => requestJson(`/admin/banners/${id}`, { method: 'DELETE' }),

  getReviews: async () => {
    const data = await requestJson('/admin/reviews');
    return (data.reviews || []).map((r) => ({ ...r, id: r._id }));
  },

  moderateReview: (id, status) => requestJson(`/admin/reviews/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  }),

  getTickets: async () => {
    const data = await requestJson('/admin/tickets');
    return (data.tickets || []).map((t) => ({ ...t, id: t._id }));
  },

  replyTicket: (id, status, adminReply) => requestJson(`/admin/tickets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, adminReply }),
  }),

  getReports: () => requestJson('/admin/reports'),
};

# Dawn Woods — Deployment & Localhost Guide

## 1. Localhost Clean Credentials (1 Account Per Role)
- **Admin Web (`http://localhost:5173/`):** `admin@dawnwoods.com` / `Admin@123`
- **Customer (Mobile App):** `user@dawnwoods.com` / `Password@123`
- **Vendor (Mobile App):** `vendor@dawnwoods.com` / `Password@123`
- **Delivery (Mobile App):** `driver@dawnwoods.com` / `Password@123`

To reset transactional data (orders/reviews/tickets) back to `0` while keeping categories, wood multipliers, coupons, banners, and products:
```powershell
cd "dawn woods app\backend"
npm run reset:clean
```

---

## 2. Production Cloud Deployment

### A. Unified Backend (`dawn woods app/backend`)
Deploy to Render, Railway, AWS EC2, or Hostinger KVM (Node 20+):
- Start command: `npm start`
- Health check path: `/api/v1/health`
- Required environment variables:
  - `NODE_ENV=production`
  - `PORT=3000`
  - `MONGODB_URI=<your MongoDB Atlas URI>`
  - `MONGODB_DB_NAME=dawn_woods_unified`
  - `CORS_ORIGINS=https://admin.yourdomain.com`
  - `JWT_ACCESS_SECRET=<32+ char random secret>`
  - `JWT_REFRESH_SECRET=<different 32+ char random secret>`
  - `CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>` (or individual `CLOUDINARY_*` keys)

### B. Admin Web Portal (`dawn woods app/admin-web`)
Deploy `dist/` to Vercel, Netlify, or Cloudflare Pages:
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_URL=https://api.yourdomain.com/api/v1`

### C. Universal Mobile App APK (`dawn woods app/universal_app`)
1. **LAN QA Debug APK** (for testing over Wi-Fi on physical Android phones with localhost backend):
```powershell
flutter build apk --debug --dart-define=API_BASE_URL=http://<YOUR_PC_LAN_IP>:3000/api/v1
```
2. **Production Release APK** (pointing to live HTTPS backend):
```powershell
flutter build apk --release --dart-define=API_BASE_URL=https://api.yourdomain.com/api/v1
```
Output APK path: `dawn woods app\universal_app\build\app\outputs\flutter-apk\app-release.apk`

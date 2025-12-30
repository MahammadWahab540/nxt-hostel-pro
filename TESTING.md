# NxtWave Hostel Inspection System - Testing Guide

## 🚀 Authentication is Now Fully Functional!

The login system now works with proper role-based authentication. Follow these steps to test:

## Creating Test Users

### Step 1: Access Backend
Click the button below to open your Lovable Cloud backend:

Then navigate to: **Authentication → Users**

### Step 2: Create Three Test Users

Create these three users in Supabase Auth:

**Super Admin**
- Email: `admin@nxtwave.com`
- Password: `Admin@123456`
- ⚠️ Copy the User ID after creation

**University Admin**  
- Email: `registrar@vit.edu.in`
- Password: `Registrar@123`
- ⚠️ Copy the User ID after creation

**Inspector**
- Email: `inspector@nxtwave.com`
- Password: `Inspector@123`
- ⚠️ Copy the User ID after creation

### Step 3: Assign Roles via SQL Editor

After creating users, go to **SQL Editor** in the backend and run this query (replace the UUIDs with actual user IDs):

```sql
-- Replace these with the actual User IDs from Step 2
-- Look in Authentication → Users to find the UUID for each user

-- Super Admin Role
INSERT INTO public.user_roles (user_id, role, university_id)
VALUES ('PASTE_ADMIN_USER_ID_HERE', 'super_admin', NULL)
ON CONFLICT (user_id, role) DO NOTHING;

-- University Admin Role (links to first university)
INSERT INTO public.user_roles (user_id, role, university_id)
VALUES (
  'PASTE_UNIVERSITY_ADMIN_USER_ID_HERE', 
  'university_admin', 
  (SELECT id FROM universities LIMIT 1)
)
ON CONFLICT (user_id, role) DO NOTHING;

-- Inspector Role
INSERT INTO public.user_roles (user_id, role, university_id)
VALUES ('PASTE_INSPECTOR_USER_ID_HERE', 'inspector', NULL)
ON CONFLICT (user_id, role) DO NOTHING;
```

## 🧪 Testing Login Flow

### Test 1: Super Admin
1. Go to `/login` page
2. Enter: `admin@nxtwave.com` / `Admin@123456`
3. Click "Sign In"
4. ✅ Should redirect to `/admin/dashboard`
5. ✅ Should see network overview with all universities
6. ✅ Console logs show: 🔐 → ✅ → navigation

### Test 2: University Admin
1. Logout (button in header)
2. Go to `/login`
3. Enter: `registrar@vit.edu.in` / `Registrar@123`
4. Click "Sign In"
5. ✅ Should redirect to `/university/dashboard`
6. ✅ Should see VIT Chennai readiness report
7. ✅ Should see 78% readiness score

### Test 3: Inspector
1. Logout
2. Go to `/login`
3. Enter: `inspector@nxtwave.com` / `Inspector@123`
4. Click "Sign In"
5. ✅ Should redirect to `/inspector/dashboard`
6. ✅ Should see inspection progress tracking
7. ✅ Should see "Start New Inspection" button

## 🔍 Debugging Tips

The login system now has extensive console logging:

- 🔐 = Login attempt started
- ✅ = Success (auth, role fetch, navigation)
- ❌ = Error occurred

**Open browser DevTools (F12) to see detailed logs during login.**

Common errors and fixes:

| Error | Cause | Solution |
|-------|-------|----------|
| "Could not load user role" | No role in user_roles table | Run Step 3 SQL query |
| "Invalid login credentials" | Wrong email/password | Check spelling, password is case-sensitive |
| "User role not found" | user_roles entry missing | Insert role in user_roles table |
| Nothing happens on click | JavaScript error | Check browser console for errors |

## Sample Data Included

The system comes pre-populated with:
- **3 Universities:** VIT Chennai, BITS Pilani, NIIT Bangalore
- **5 Sample Rooms:** Various room types with different scores
- **Room Types:**
  - 2-Sharing AC (₹80,000) - Premium
  - 2-Sharing Non-AC (₹60,000)
  - 3-Sharing AC (₹60,000)
  - 4-Sharing Non-AC (₹35,000) - Budget

## Key Features to Verify

### Design & Branding
- ✅ Professional blue color scheme (#2563EB)
- ✅ Traffic light status system (Green/Yellow/Red)
- ✅ Clean, spacious layouts
- ✅ Enterprise-grade aesthetic
- ✅ Mobile-responsive design

### Security & Permissions
- ✅ Role-based access control (RLS policies)
- ✅ Each role sees only authorized data
- ✅ Secure authentication flow
- ✅ Auto-redirect based on role
- ✅ Protected routes

### Data Integrity
- ✅ All tables have proper indexes
- ✅ Foreign key relationships enforced
- ✅ Automatic timestamp updates
- ✅ Profile auto-creation on signup

## Phase 1 MVP Status ✅

**Completed:**
1. ✅ Role-based authentication (3 roles)
2. ✅ Database schema with RLS
3. ✅ Three role-specific dashboards
4. ✅ Sample data seeded
5. ✅ Professional design system
6. ✅ Secure routing
7. ✅ Mobile-responsive layouts

**Next Phase Features** (Not Yet Built):
- Inspector inspection workflow (photo/video upload)
- AI photo analysis integration
- Issue tracking system
- Re-inspection workflow
- PDF report generation
- Voice assistant (NAVI)
- Pattern detection analytics

## Troubleshooting

### Can't Login?
- Verify user exists in Authentication → Users
- Check user has correct role in `user_roles` table
- Ensure `university_id` is set for university_admin role

### Wrong Dashboard?
- Verify role in `user_roles` table matches expected value
- Clear browser cache and try again
- Check browser console for errors

### Missing Data?
- Universities and rooms are pre-seeded
- Check Database → Tables to verify data exists

## Next Steps

To continue development:
1. Build inspector inspection workflow (photo/video uploads)
2. Integrate AI photo analysis (Claude Vision API)
3. Create issue tracking system
4. Build PDF report generation
5. Add re-inspection tracking
6. Implement analytics and charts

---

**Built with:** React, TypeScript, Tailwind CSS, Lovable Cloud (Supabase)
**Security:** Row Level Security (RLS), Role-based access control
**Design:** Professional enterprise aesthetic, mobile-responsive

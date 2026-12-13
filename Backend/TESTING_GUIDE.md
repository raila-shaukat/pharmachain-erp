# PharmaChain - Complete Testing Guide (Roman Urdu + English)

Har step ke saamne **Expected** likha hai. Jo expected se alag ho, usay "Problem list" mein likh lein
(screen ka screenshot + browser ka F12 > Console error + Backend terminal ka error).

---
## 0. Tayyari (ek dafa)
```bash
cd Backend
npm install
npm run setup        # tables + 3 branches + login accounts
npm run seed:demo    # dummy data: medicines, stock, sales, orders, finance ...
npm start            # terminal khula rakhein (errors yahin dikhte hain)
```
Doosre terminal mein: `cd Frontend` > `npm install` > `npm run dev` > browser mein dikhaya gaya link kholein.

**Sab kuch dobara fresh karna ho:** MySQL mein `DROP DATABASE pharmacy_chain;` phir `npm run setup` aur `npm run seed:demo`.

### Login accounts
| Role | Email | Password |
|---|---|---|
| Super Admin (SA) | superadmin@pharmacychain.com | SuperAdmin123! |
| Branch Admin 1 / 2 / 3 (BA) | branchadmin1@pharmacychain.com (2, 3) | BranchAdmin123! |
| Cashier 1 / 2 / 3 (CA) | user1@pharmacychain.com (2, 3) | User123! |

Branch 1 = Rawalpindi, Branch 2 = Islamabad, Branch 3 = Lahore.

### Demo data mein kya hai (taake aap ko pata ho kya dikhna chahiye)
- 5 + 16 = **21 medicines** (kuch "Prescription needed")
- **4 suppliers**, har branch ke **6 customers** (18 total)
- Har branch mein stock: kuch **low stock** (20 ya kam), kuch **expiring soon** (60 din ke andar), 1 **expired** batch (Paracetamol), 1 **zero quantity** batch (ORS)
- **4 purchase orders**: 2 PENDING, 1 CANCELLED, 1 RECEIVED
- **2 transfers**: 1 PENDING (Branch 1 > Branch 2, Vitamin C x15), 1 REJECTED
- **27 sales** pichhle 25 din ki, **18 finance records** (income + expense)

---
## 1. Login aur Roles
| # | Step | Expected |
|---|---|---|
| 1.1 | Login page kholein | Green/white page, "Connected and ready" (system status) |
| 1.2 | Ghalat password se login | "Invalid credentials" error |
| 1.3 | SA se login | Dashboard khulta hai, sidebar mein Administration section (Branches, Staff, Module Builder, Activity Log, Backup, Security) |
| 1.4 | Logout > BA1 se login | Sidebar mein Branches / Module Builder / Activity Log / Backup / Security **nahi** hain |
| 1.5 | Logout > CA1 se login | Sirf Dashboard, Sales, Customers, Medicines, Stock aur My Profile |
| 1.6 | CA1 ho kar address bar mein `/branches` ya `/audit-logs` likhein | "Access denied" page aata hai |
| 1.8 | Note: ek network se 15 minute mein 30 login tak allowed hain | Zyada par "Too many login attempts"; Backend restart karein ya 15 minute rukein |
| 1.7 | Ghalat password 5 dafa try karein (kisi demo user par) | Account 15 min ke liye lock: "Account locked..." (test ke baad MySQL mein `UPDATE users SET failed_attempts=0, locked_until=NULL;` chalayein) |

## 2. Dashboards (har role se)
| # | Step | Expected |
|---|---|---|
| 2.1 | SA dashboard | "About PharmaChain" card, sales/stock/staff ke numbers, low stock / expiring alerts, branch-wise revenue |
| 2.2 | BA1 dashboard | Sirf Branch 1 ka data |
| 2.3 | CA1 dashboard | Cashier wala simple dashboard, koi error banner nahi |
| 2.4 | Topbar ka bell icon | Low stock / expiry / pending transfer alerts ki list (demo data ki wajah se alerts hone chahiye) |

## 3. Branches (SA)
> **Kahan milega:** sirf **Super Admin** ko. Dashboard par "Add / manage branches" card, ya menu mein Administration > Branches > **Add Branch**. Nayi branch list mein sab se aakhri page par aati hai (10 per page), is liye ab list khud us page par chali jati hai.
| # | Step | Expected |
|---|---|---|
| 3.1 | Branches > Add: "Pharmacy - Karachi", city Karachi, phone 021-5555555 | Success message, list mein nayi branch |
| 3.2 | Wohi naam dobara add karein | Error: "branch with this name already exists" |
| 3.3 | Karachi ko Edit karein: city "Karachi City" | List mein update |
| 3.4 | "Pharmacy - Rawalpindi" Delete karein | Error: branch mein users/stock hain, delete nahi hoti |
| 3.5 | Karachi ko Delete karein | Confirm dialog > delete ho jati hai |

## 4. Staff & Users
| # | Step | Expected |
|---|---|---|
| 4.1 | SA: Add user - role Branch Admin, branch Lahore, password 8+ chars | Ban jata hai |
| 4.2 | Password 5 characters ka dein | "at least 8 characters" error |
| 4.3 | Wohi email dobara | "already exists" error |
| 4.4 | Naye user ko Edit karein (naam badlein, naya password) | Update; naye password se login hota hai |
| 4.5 | "Deactivate" dabayein, phir us user se login | "account has been deactivated" |
| 4.6 | "Activate" karein, login dobara | Login ho jata hai |
| 4.7 | BA1: Add user - cashier | Sirf USER role ban sakta hai, branch khud Branch 1 |
| 4.8 | BA1 kisi doosri branch ka user edit/delete nahi kar sakta | List mein sirf apni branch ke users |
| 4.9 | Jis cashier ne sale ki hai (user1) usay Delete karein | Error: history hai, "Deactivate" karein |
| 4.10 | Naya bina-history wala user Delete karein | Delete ho jata hai |

## 5. Medicines
| # | Step | Expected |
|---|---|---|
| 5.1 | BA1: Add "Test Syrup", category Test, price 150, Prescription tick | Ban jati hai, "Prescription needed" badge |
| 5.2 | Price 0 ya negative | Error |
| 5.3 | Edit: price 175 | List mein 175 |
| 5.4 | Search box mein "para" | Sirf Paracetamol wale rows |
| 5.5 | "Test Syrup" Delete | Delete ho jati hai |
| 5.6 | "Panadol 500mg" Delete (stock/sales mein use hoti hai) | Error: "used in stock, sales or orders" |
| 5.7 | CA1: Medicines page | List dikhti hai, **Add/Edit/Delete buttons nahi** |

## 6. Suppliers
| # | Step | Expected |
|---|---|---|
| 6.1 | BA1: Add "Test Supplier", contact 0300-1112223 | Ban jata hai |
| 6.2 | Edit contact, phir Delete | Dono kaam karein |
| 6.3 | "Getz Pharma" Delete (is ke orders hain) | Error: has purchase orders |

## 7. Customers
| # | Step | Expected |
|---|---|---|
| 7.1 | **CA1 se** Customers page kholein | List khulti hai (koi "Forbidden" nahi) - sirf Branch 1 ke 6 customers |
| 7.2 | CA1: Add customer (branch ka option nahi dikhna chahiye) | Ban jata hai |
| 7.3 | CA1: Edit customer ka naam | Update |
| 7.4 | CA1 ke paas Delete button nahi | Sirf BA/SA delete kar sakte hain |
| 7.5 | BA1: Delete customer | Delete; unke purane bills bache rehte hain |
| 7.6 | SA: Add customer - branch select karna parta hai | Ban jata hai |
| 7.7 | "View" dabayein | Us customer ki purchase history |
| 7.8 | **Phone check:** customer ka number `03001234567` (11 digits) | Save ho jata hai, `0300-1234567` ki shakal mein dikhta hai |
| 7.9 | Number `030012345678` (12 digit), `0300123456` (10 digit), `12345678901` ya `+92 300 1234567` (sahi hai) | Pehle 3 par laal error, +92 wala accept |
| 7.10 | Branch / supplier ka phone: `051-1234567` ya `0300-1234567` sahi, `0511234567890123` ghalat | Ghalat par error |

## 8. Stock / Inventory (expiry rules)
| # | Step | Expected |
|---|---|---|
| 8.1 | BA1: Add stock - Panadol, qty 50, batch T-1, expiry **kal ki date se pehle** (past) | Date picker past date allow nahi karta; zabardasti ho to error "Expiry date cannot be in the past" |
| 8.2 | Wohi stock, expiry 1 saal baad | Add ho jata hai |
| 8.3 | Qty 0 ya -5 ya 2.5 | Error |
| 8.4 | Edit batch: qty 70 | Update |
| 8.5 | Table mein rows ka status | "Low", "Expiring soon" (amber), "Expired" (red), "Good" (green) |
| 8.6 | Purani expired batch (Paracetamol EXPIRED-1) ki qty edit karein | Allow (sirf expiry date badalne par check hota hai) |
| 8.7 | Batch Delete | Confirm > delete |
| 8.8 | BA1 sirf Branch 1 ka stock dekhta hai | Dusri branch ka stock nahi |

## 9. Purchase Orders (poora cycle)
| # | Step | Expected |
|---|---|---|
| 9.1 | BA1: New order - supplier Searle, Brufen x50 @ 45 | Status PENDING, total Rs. 2,250 |
| 9.2 | Order ko **Edit** karein: qty 80 | Total badal jata hai |
| 9.3 | **Receive** dabayein, expiry **past** date dein | Error |
| 9.4 | Receive, expiry 1 saal baad | Status RECEIVED |
| 9.5 | Stock page kholein | Brufen ki nayi batch +80 qty ke saath, sahi expiry |
| 9.6 | Received order par Delete / Receive dobara | Delete button nahi; dobara receive nahi hota |
| 9.7 | Naya order banayein > **Cancel** | Status CANCELLED |
| 9.8 | Cancelled order > **Delete** | Delete ho jata hai |
| 9.9 | Demo ka PENDING order (Amoxil + Flagyl) Receive karein | Stock mein dono add |

## 10. Sales / Billing (sab se zaroori)
| # | Step | Expected |
|---|---|---|
| 10.1 | CA1 > Sales > Billing Counter. Pehle Brufen ka stock number note karein (Stock page) | |
| 10.2 | Customer "Walk-in" rakhein, Brufen x2 + Calpol x1 add karein | Cart total sahi (price x qty) |
| 10.3 | Stock se zyada qty daalein (e.g. 9999) | Cart limit / error "Insufficient stock" |
| 10.4 | Checkout | Success + receipt, "Print" kaam kare |
| 10.5 | Stock page dobara | Brufen -2, Calpol -1 |
| 10.6 | **Expired batch** wali medicine (Paracetamol): cart mein qty available sirf non-expired batches ki gini jati hai | Expired batch ki qty count nahi hoti |
| 10.7 | Sales History tab | Nayi sale sab se upar, branch naam, cashier naam |
| 10.8 | "View" | Medicines ki list ke saath detail |
| 10.9 | CA1 ko "Cancel sale" ka button nahi dikhna chahiye | |
| 10.10 | BA1: usi sale par **Cancel sale** | Sale gayab, **stock wapas** purani value par |
| 10.11 | Registered customer chun kar sale | Customers > View mein ye bill nazar aaye |
| 10.12 | SA ke paas "Billing Counter" tab nahi (sirf History) | Sahi hai - SA ki koi branch nahi |

## 11. Stock Transfers
| # | Step | Expected |
|---|---|---|
| 11.1 | BA1: Demo ka PENDING transfer (Vitamin C x15 > Islamabad) | List mein dikhe |
| 11.2 | Branch 1 ka Vitamin C stock + Branch 2 ka stock note karein | |
| 11.3 | **Approve** | Status COMPLETED; Branch 1 mein -15, Branch 2 mein +15 **batch no. aur expiry ke saath** |
| 11.4 | Naya transfer: qty stock se zyada | Error "not enough stock" |
| 11.5 | Naya transfer > **Edit** qty > **Reject** | Status REJECTED, stock nahi hila |
| 11.6 | Rejected transfer **Delete** | Delete |
| 11.7 | COMPLETED transfer par Delete | Button nahi / error |
| 11.8 | **SA** se transfer request: "Sending Branch" dropdown hona chahiye | Request ban jati hai |
| 11.9 | BA2 se login: transfers mein dono (bhejne wali aur milne wali) transfers dikhein, lekin Approve sirf bhejne wali branch kar sake | |

## 12. Finance
| # | Step | Expected |
|---|---|---|
| 12.1 | BA1: Add - EXPENSE, 5000, "Test", date **kal ki** | Ban jata hai |
| 12.2 | Date **aane wale din** ki | Date picker rokta hai / error "cannot be in the future" |
| 12.3 | Edit amount 5500; summary cards update hon | |
| 12.4 | Delete | Totals se nikal jata hai |
| 12.5 | Income vs Expense totals demo data se match karein | |
| 12.6 | CA1 ko Finance menu nahi dikhna chahiye | |

## 13. Reports + Date restrictions + Downloads (SA ya BA)
| # | Step | Expected |
|---|---|---|
| 13.1 | Reports page: charts/cards demo sales dikhayein | |
| 13.2 | Start date = **kal ke baad ki** (future) | Date picker rokta hai; zabardasti ho to laal error, report apply nahi hoti |
| 13.3 | Start 10 din pehle, End **15 din pehle** (end < start) | Laal error "End date cannot be before the start date" |
| 13.4 | End date aaj se aage | Error / picker rokta hai |
| 13.5 | Start 20 din pehle, End aaj | Sirf us period ka data; filter lagne par cards badal jayein |
| 13.6 | Download box: har type (Sales, Finance, Inventory, Transfers, Purchase orders) ka **Excel (CSV)** | File download, Excel mein khulti hai, columns sahi |
| 13.7 | Wohi types ka **PDF** | Green header wala PDF |
| 13.8 | SA: branch filter Lahore + download | Sirf Lahore ka data |
| 13.9 | BA1: download | Sirf Branch 1 ka data (branch select nahi hota) |

## 14. Activity Log / Audit Logs (SA)
| # | Step | Expected |
|---|---|---|
| 14.1 | Log list | Aap ke ab tak ke tamam actions: LOGIN_SUCCESS, CREATE_..., UPDATE_..., DELETE_... user ke naam ke saath |
| 14.2 | Filter: action, user, branch, search | Sahi filter |
| 14.3 | Start date **future** | Laal error, download disabled |
| 14.4 | End date **start se pehle** | Laal error "End date cannot be before the start date" |
| 14.5 | Valid range (7 din pehle - aaj) | Sirf us period ke logs |
| 14.6 | **Download Excel (CSV)** | File: Log ID, Date, User, Branch, Action, Table, Record, Details, IP |
| 14.7 | **Download PDF** | Filter kiye hue logs ka PDF |
| 14.8 | Logs ko edit/delete ka koi button | **Nahi hona chahiye** (read-only) |
| 14.9 | BA1 `/audit-logs` kholein | Access denied |

## 15. Module Builder (naya module - sir ki requirement)
> **Kahan milega:** sirf **Super Admin** ko. Dashboard par "Create a new module" ka bada card hai, ya left menu mein Administration > **Module Builder**. Branch Admin / Cashier ko yeh page nahi dikhta.
| # | Step | Expected |
|---|---|---|
| 15.1 | SA > Module Builder > Create New Module. Name "Doctors Directory", icon Stethoscope, roles: **Branch Admins** tick | |
| 15.2 | Fields: "Doctor Name" (Short text, Required), "Speciality" (Dropdown: GP, Cardiologist, Dentist), "Consultation Fee" (Number), "Joined On" (Date - *cannot be in the future*), "Active" (Yes/No) | |
| 15.3 | Create | Success; sidebar mein **Extra Modules > Doctors Directory** aa jata hai |
| 15.4 | Module kholein > Add New: Doctor Name khali chhor kar save | Error "required" |
| 15.5 | "Joined On" mein future date | Error / picker rokta hai |
| 15.6 | Sahi data daal kar save | Table mein record |
| 15.7 | Edit karein, phir search, phir Delete | Teeno kaam karein |
| 15.8 | **Excel (CSV)** aur **PDF** download | Dono chalein |
| 15.9 | BA1 se login | Sidebar mein "Doctors Directory" dikhe; BA1 ka record sirf Branch 1 mein |
| 15.10 | CA1 se login | Module **nahi** dikhna chahiye (roles mein USER tick nahi tha); `/modules/doctors-directory` kholne par "Module not found" |
| 15.11 | SA: module Edit > roles mein Staff tick > save; CA1 refresh | Ab CA1 ko dikhe (delete button nahi) |
| 15.12 | SA: "Switch off" | Sab ke sidebar se hat jata hai |
| 15.13 | SA: Module Delete | Module + uske records delete |

## 16. Backup & Restore (SA)
| # | Step | Expected |
|---|---|---|
| 16.1 | "Backup Now" | Success; list mein nayi backup (date ke naam se) |
| 16.2 | Ek test medicine add karein (backup ke **baad**) | |
| 16.3 | Us backup par **Restore** | Success |
| 16.4 | Medicines list | Test medicine gayab (data backup wali halat par aa gaya) |
| 16.5 | Activity Log | Purane logs maujood (restore se logs nahi mitte) |
| 16.6 | Restore ke baad dobara login karna parh sakta hai | Normal hai |

## 17. Security checks
| # | Step | Expected |
|---|---|---|
| 17.1 | Security page (SA) | Controls ki list saaf zubaan mein |
| 17.2 | BA1 login: Stock page mein sirf Branch 1; Reports mein branch select nahi | Branch isolation |
| 17.3 | Browser F12 > Network: koi API 500 error nahi aana chahiye | |
| 17.4 | Profile > Change password (ghalat purana password) | Error "Current password is incorrect" |
| 17.5 | Sahi purana + naya 8+ chars | Success; logout/login naye password se |
| 17.6 | Login ke baad Backend band karke koi page kholein | Saaf error message, white screen nahi |
| 17.7 | Optional: `Backend/attack-system` ke scripts (SQL injection / brute force) chalayen | Sab attacks block hon |

## 18. Aakhri Check
- [ ] Backend terminal mein koi **red error / stack trace** nahi
- [ ] Browser Console (F12) mein koi red error nahi
- [ ] Har role ne apni pages dekh li
- [ ] Har module mein Create, Edit, Delete aur Download test ho gaya
- [ ] Date rules (future start, end < start, past expiry) teeno jagah test ho gaye

## Problem list (yahan likhte jayein)
| Module | Step # | Kya hua | Expected kya tha | Error message |
|---|---|---|---|---|
|  |  |  |  |  |

Koi bhi step fail ho to us ka step number, screenshot aur terminal ka error mujhe bhej dein.

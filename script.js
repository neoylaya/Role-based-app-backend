// Opened through VS Code Live Server (port 5500): talk to the local backend.
// Served by the backend itself (local :3000 or hosted): use the same origin.
const API_URL = location.port === "5500" ? "http://localhost:3000/api" : "/api";
const STORAGE_KEY = "ipt_demo_v1";

let currentUser = null;

window.db = { accounts: [], departments: [], employees: [], requests: [] };

/* ========================= STORAGE ========================= */

function loadFromStorage() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (!data) throw "No data";
        window.db = {
            accounts: data.accounts || [],
            departments: data.departments || [],
            employees: data.employees || [],
            requests: data.requests || []
        };
    } catch {
        window.db = {
            accounts: [],
            departments: [
                { id: 1, name: "Engineering", description: "Software team" },
                { id: 2, name: "HR", description: "Human Resources" }
            ],
            employees: [],
            requests: []
        };
        saveToStorage();
    }
}

function saveToStorage() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(window.db));
}

/* ========================= TOAST ========================= */

function showToast(message, type = "success") {
    const color = type === "success" ? "bg-success" : type === "danger" ? "bg-danger" : "bg-warning text-dark";
    const toast = document.createElement("div");
    toast.className = `toast align-items-center text-white ${color} border-0 show mb-2`;
    toast.setAttribute("role", "alert");
    toast.innerHTML = `<div class="d-flex"><div class="toast-body">${message}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" onclick="this.closest('.toast').remove()"></button></div>`;
    document.getElementById("toastContainer").appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

/* ========================= ROUTING ========================= */

function navigateTo(hash) {
    window.location.hash = hash;
}

const protectedRoutes = ["#/profile", "#/my-requests"];
const adminRoutes = ["#/employees", "#/accounts", "#/departments"];

function handleRouting() {
    const hash = window.location.hash || "#/";

    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));

    if (protectedRoutes.includes(hash) && !currentUser) {
        navigateTo("#/login");
        return;
    }

    if (adminRoutes.includes(hash) && (!currentUser || currentUser.role !== "admin")) {
        navigateTo("#/");
        showToast("Access denied.", "danger");
        return;
    }

    const routes = {
        "#/": () => showPage("home-page"),
        "#/register": () => showPage("register-page"),
        "#/login": () => showPage("login-page"),
        "#/verify-email": () => {
            showPage("verify-email-page");
            const email = localStorage.getItem("unverified_email") || "";
            document.getElementById("verifyMessage").textContent = `A verification link has been sent to ${email}`;
        },
        "#/profile": () => { showPage("profile-page"); renderProfile(); },
        "#/employees": () => { showPage("employees-page"); renderEmployeesTable(); },
        "#/accounts": () => { showPage("accounts-page"); renderAccountsList(); },
        "#/departments": () => { showPage("departments-page"); renderDeptsList(); },
        "#/my-requests": () => { showPage("my-requests-page"); renderMyRequests(); }
    };

    const handler = routes[hash] || routes["#/"];
    handler();
}

function showPage(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("active");
}

window.addEventListener("hashchange", handleRouting);

/* ========================= STEP 2: AUTH HEADER ========================= */

function getAuthHeader() {
    const token = sessionStorage.getItem("authToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
}

/* ========================= STEP 2: GET DISPLAY EMAIL ========================= */

function getDisplayEmail(usernameOrEmail) {
    if (!usernameOrEmail) return "";
    if (usernameOrEmail.includes("@")) return usernameOrEmail;
    const acc = window.db.accounts.find(function(a) {
        return a.username === usernameOrEmail;
    });
    if (acc && acc.email) return acc.email;
    return usernameOrEmail + "@gmail.com";
}

/* ========================= AUTH STATE (Step 3) ========================= */

function getNavDisplayName(user) {
    if (!user) return "User";
    if (user.username === "admin") return "Admin Neo";
    const identifier = user.username || "";
    if (identifier.includes("@")) {
        return capitalize(identifier.split("@")[0]);
    }
    return capitalize(identifier);
}

function setAuthState(isAuth, user = null) {
    const body = document.body;
    if (isAuth) {
        currentUser = user;
        body.classList.remove("not-authenticated");
        body.classList.add("authenticated");

        // Find matching local account to get role, name, email
        var navAcc = window.db.accounts.find(function(a) {
            return a.username === user.username
                || a.email === user.username
                || a.email === getDisplayEmail(user.username);
        });

        var effectiveRole = (navAcc && navAcc.role) ? navAcc.role : user.role;
        currentUser.role = effectiveRole;

        if (effectiveRole === "admin") {
            body.classList.add("is-admin");
        } else {
            body.classList.remove("is-admin");
        }

        // Display name: prefer local full name, fallback to username
        var navName = (navAcc && (navAcc.firstName || navAcc.lastName))
            ? (navAcc.firstName + " " + navAcc.lastName).trim()
            : getNavDisplayName(user);

        document.getElementById("nav-username").innerText = navName;

    } else {
        currentUser = null;
        body.classList.remove("authenticated", "is-admin");
        body.classList.add("not-authenticated");
        document.getElementById("nav-username").innerText = "User";
    }
}

/* ========================= LOGOUT ========================= */

function logout() {
    sessionStorage.removeItem("authToken");
    sessionStorage.removeItem("currentUser");
    setAuthState(false);
    showToast("Logged out successfully.");
    navigateTo("#/");
}

/* ========================= REGISTRATION (Backend) ========================= */

document.getElementById("registerForm").addEventListener("submit", async function (e) {
    e.preventDefault();

    const raw = document.getElementById("regEmail").value.trim();
    const username = raw.includes("@") ? raw.split("@")[0] : raw;
    const password = document.getElementById("regPassword").value;
    const errEl = document.getElementById("registerError");
    errEl.textContent = "";

    if (password.length < 6) {
        errEl.textContent = "Password must be at least 6 characters.";
        return;
    }

    try {
        const res = await fetch(`${API_URL}/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });

        const data = await res.json();

        if (!res.ok) {
            errEl.textContent = data.error || "Registration failed.";
            return;
        }

        showToast("Registration successful! You may now log in.");
        navigateTo("#/login");

    } catch (err) {
        errEl.textContent = "Server error. Is the backend running?";
    }
});

/* ========================= LOGIN (Backend) ========================= */

document.getElementById("loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();

    // If user types an email like admin@gmail.com, strip to just "admin"
    const raw = document.getElementById("loginEmail").value.trim();
    const username = raw.includes("@") ? raw.split("@")[0] : raw;

    const password = document.getElementById("loginPassword").value;
    const errEl = document.getElementById("loginError");
    errEl.textContent = "";

    try {
        const res = await fetch(`${API_URL}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });

        const data = await res.json();

        if (!res.ok) {
            errEl.textContent = data.error || "Login failed.";
            return;
        }

        sessionStorage.setItem("authToken", data.token);

        // Merge backend user with local account data
        var merged = Object.assign({}, data.user);
        var localMatch = window.db.accounts.find(function(a) {
            return a.username === data.user.username
                || a.email === data.user.username
                || a.email === getDisplayEmail(data.user.username);
        });

        if (localMatch) {
            merged.role      = localMatch.role;
            merged.firstName = localMatch.firstName;
            merged.lastName  = localMatch.lastName;
            merged.email     = localMatch.email || data.user.username;
        }

        // Save merged user to sessionStorage
        sessionStorage.setItem("currentUser", JSON.stringify(merged));
        setAuthState(true, merged);
        showToast("Welcome back, " + getNavDisplayName(merged) + "!");
        navigateTo("#/profile");

    } catch (err) {
        errEl.textContent = "Server error. Is the backend running?";
    }
});

/* ========================= PROFILE (calls /api/profile) ========================= */

async function renderProfile() {
    const infoDiv = document.getElementById("profileInfo");

    try {
        const res = await fetch(`${API_URL}/profile`, {
            headers: { ...getAuthHeader(), "Content-Type": "application/json" }
        });

        const data = await res.json();

        if (res.ok) {
            const u = data.user;

            // Get full name AND role from local db (local role overrides backend)
            const localAcc = window.db.accounts.find(function(a) {
                return a.username === u.username
                    || a.email === u.username
                    || a.email === getDisplayEmail(u.username);
            });

            const fullName = (localAcc && (localAcc.firstName || localAcc.lastName))
                ? (localAcc.firstName + " " + localAcc.lastName).trim()
                : u.username;

            const displayRole  = (localAcc && localAcc.role) ? localAcc.role : u.role;
            const displayEmail = (localAcc && localAcc.email) ? localAcc.email : getDisplayEmail(u.username);

            infoDiv.innerHTML = `
                <div class="profile-card">
                    <h4 class="mb-4">My Profile</h4>
                    <div class="profile-info-block">
                        <p class="profile-name">${fullName}</p>
                        <div class="profile-row">
                            <span class="profile-label">Email</span>
                            <span class="profile-value">${displayEmail}</span>
                        </div>
                        <div class="profile-row">
                            <span class="profile-label">Role</span>
                            <span class="role-badge role-${displayRole}">${capitalize(displayRole)}</span>
                        </div>
                    </div>
                    <button class="btn btn-edit-profile w-100 mt-4" onclick="toggleEditProfile()">
                        ✏️ Edit Profile
                    </button>
                    <div id="editProfileInline" class="edit-profile-form d-none mt-4">
                        <hr>
                        <p class="fw-semibold mb-3">Edit Profile</p>
                        <div class="row g-2 mb-2">
                            <div class="col">
                                <input type="text" class="form-control" id="inlineEditFirst" placeholder="First Name">
                            </div>
                            <div class="col">
                                <input type="text" class="form-control" id="inlineEditLast" placeholder="Last Name">
                            </div>
                        </div>
                        <div class="mb-3">
                            <input type="email" class="form-control" id="inlineEditEmail" placeholder="Email">
                        </div>
                        <div id="inlineEditError" class="text-danger mb-2"></div>
                        <div class="d-flex gap-2">
                            <button class="btn btn-success btn-sm px-4" onclick="saveInlineProfile()">Save Changes</button>
                            <button class="btn btn-outline-secondary btn-sm px-3" onclick="toggleEditProfile()">Cancel</button>
                        </div>
                    </div>
                </div>
            `;

            const nameParts = fullName.split(" ");
            document.getElementById("inlineEditFirst").value = nameParts[0] || "";
            document.getElementById("inlineEditLast").value  = nameParts.slice(1).join(" ") || "";
            document.getElementById("inlineEditEmail").value = displayEmail;

        } else {
            infoDiv.innerHTML = `<p class="text-danger">Could not load profile. Please log in again.</p>`;
        }

    } catch {
        infoDiv.innerHTML = `<p class="text-danger">Network error loading profile.</p>`;
    }
}

function toggleEditProfile() {
    document.getElementById("editProfileInline").classList.toggle("d-none");
}

function saveInlineProfile() {
    const first = document.getElementById("inlineEditFirst").value.trim();
    const last  = document.getElementById("inlineEditLast").value.trim();
    const email = document.getElementById("inlineEditEmail").value.trim();
    const errEl = document.getElementById("inlineEditError");
    errEl.textContent = "";

    if (!first || !email) { errEl.textContent = "First name and email are required."; return; }

    if (currentUser) {
        currentUser.displayFirst = first;
        currentUser.displayLast  = last;
        currentUser.email        = email;
        sessionStorage.setItem("currentUser", JSON.stringify(currentUser));
    }

    showToast("Profile updated!");
    renderProfile();
}

/* ========================= EMPLOYEES (localStorage) ========================= */

function renderEmployeesTable() {
    const tbody = document.getElementById("employeesTableBody");
    if (!window.db.employees || window.db.employees.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">No employees.</td></tr>`;
        return;
    }
    tbody.innerHTML = window.db.employees.map((emp, i) => {
        const dept = window.db.departments.find(d => d.id == emp.deptId);
        const user = window.db.accounts.find(a => a.email === emp.userEmail);
        const name = user ? `${user.firstName} ${user.lastName}` : emp.userEmail;
        return `<tr>
            <td>${emp.empId}</td>
            <td>${name}</td>
            <td>${emp.position}</td>
            <td>${dept ? dept.name : "—"}</td>
            <td>
                <button class="btn btn-outline-primary btn-sm me-1" onclick="editEmployee(${i})">Edit</button>
                <button class="btn btn-outline-danger btn-sm" onclick="deleteEmployee(${i})">Delete</button>
            </td>
        </tr>`;
    }).join("");
}

function showEmployeeForm(i = null) {
    document.getElementById("employeeForm").classList.remove("d-none");
    document.getElementById("empError").textContent = "";
    const deptSel = document.getElementById("empDept");
    deptSel.innerHTML = window.db.departments.map(d => `<option value="${d.id}">${d.name}</option>`).join("");

    if (i !== null) {
        const emp = window.db.employees[i];
        document.getElementById("empEditIndex").value = i;
        document.getElementById("empId").value        = emp.empId;
        document.getElementById("empEmail").value     = emp.userEmail;
        document.getElementById("empPosition").value  = emp.position;
        document.getElementById("empDept").value      = emp.deptId;
        document.getElementById("empHireDate").value  = emp.hireDate;
        document.getElementById("employeeFormTitle").textContent = "Edit Employee";
    } else {
        document.getElementById("empEditIndex").value = "";
        document.getElementById("empId").value        = "";
        document.getElementById("empEmail").value     = "";
        document.getElementById("empPosition").value  = "";
        document.getElementById("empHireDate").value  = "";
        document.getElementById("employeeFormTitle").textContent = "Add Employee";
    }
}

function hideEmployeeForm() {
    document.getElementById("employeeForm").classList.add("d-none");
}

function saveEmployee() {
    const idx       = document.getElementById("empEditIndex").value;
    const empId     = document.getElementById("empId").value.trim();
    const userEmail = document.getElementById("empEmail").value.trim();
    const position  = document.getElementById("empPosition").value.trim();
    const deptId    = document.getElementById("empDept").value;
    const hireDate  = document.getElementById("empHireDate").value;
    const errEl     = document.getElementById("empError");
    errEl.textContent = "";

    if (!empId || !userEmail || !position) { errEl.textContent = "All fields are required."; return; }

    const data = { empId, userEmail, position, deptId, hireDate };
    if (idx !== "") window.db.employees[parseInt(idx)] = data;
    else window.db.employees.push(data);

    saveToStorage();
    hideEmployeeForm();
    renderEmployeesTable();
    showToast("Employee saved!");
}

function editEmployee(i) { showEmployeeForm(i); }

function deleteEmployee(i) {
    if (!confirm("Delete this employee?")) return;
    window.db.employees.splice(i, 1);
    saveToStorage();
    renderEmployeesTable();
    showToast("Employee deleted.", "danger");
}

/* ========================= DEPARTMENTS (localStorage) ========================= */

function renderDeptsList() {
    const tbody = document.getElementById("deptsTableBody");
    if (!window.db.departments || window.db.departments.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center text-muted">No departments.</td></tr>`;
        return;
    }
    tbody.innerHTML = window.db.departments.map((d, i) => `
        <tr>
            <td>${d.name}</td>
            <td>${d.description}</td>
            <td>
                <button class="btn btn-outline-primary btn-sm me-1" onclick="editDept(${i})">Edit</button>
                <button class="btn btn-outline-danger btn-sm" onclick="deleteDept(${i})">Delete</button>
            </td>
        </tr>
    `).join("");
}

function showDeptForm(i = null) {
    document.getElementById("deptForm").classList.remove("d-none");
    if (i !== null) {
        const d = window.db.departments[i];
        document.getElementById("deptEditIndex").value = i;
        document.getElementById("deptName").value      = d.name;
        document.getElementById("deptDesc").value      = d.description;
    } else {
        document.getElementById("deptEditIndex").value = "";
        document.getElementById("deptName").value      = "";
        document.getElementById("deptDesc").value      = "";
    }
}

function hideDeptForm() { document.getElementById("deptForm").classList.add("d-none"); }

function saveDept() {
    const idx  = document.getElementById("deptEditIndex").value;
    const name = document.getElementById("deptName").value.trim();
    const desc = document.getElementById("deptDesc").value.trim();
    if (!name) { showToast("Department name is required.", "danger"); return; }

    if (idx !== "") {
        window.db.departments[parseInt(idx)].name        = name;
        window.db.departments[parseInt(idx)].description = desc;
    } else {
        const newId = window.db.departments.length
            ? Math.max(...window.db.departments.map(d => d.id)) + 1 : 1;
        window.db.departments.push({ id: newId, name, description: desc });
    }
    saveToStorage();
    hideDeptForm();
    renderDeptsList();
    showToast("Department saved!");
}

function editDept(i) { showDeptForm(i); }

function deleteDept(i) {
    if (!confirm("Delete this department?")) return;
    window.db.departments.splice(i, 1);
    saveToStorage();
    renderDeptsList();
    showToast("Department deleted.", "danger");
}

/* ========================= ACCOUNTS (localStorage) ========================= */

function renderAccountsList() {
    const tbody = document.getElementById("accountsTableBody");
    if (!window.db.accounts || window.db.accounts.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">No accounts.</td></tr>`;
        return;
    }
    tbody.innerHTML = window.db.accounts.map((acc, i) => `
        <tr>
            <td>${acc.firstName} ${acc.lastName}</td>
            <td>${acc.email}</td>
            <td>${capitalize(acc.role)}</td>
            <td>${acc.verified ? "✅" : "—"}</td>
            <td>
                <button class="btn btn-outline-primary btn-sm me-1" onclick="editAccount(${i})">Edit</button>
                <button class="btn btn-outline-warning btn-sm me-1" onclick="resetPassword(${i})">Reset Password</button>
                <button class="btn btn-outline-danger btn-sm" onclick="deleteAccount(${i})">Delete</button>
            </td>
        </tr>
    `).join("");
}

function showAccountForm(i = null) {
    document.getElementById("accountForm").classList.remove("d-none");
    document.getElementById("accError").textContent = "";
    if (i !== null) {
        const acc = window.db.accounts[i];
        document.getElementById("accEditEmail").value  = acc.email;
        document.getElementById("accFirst").value      = acc.firstName;
        document.getElementById("accLast").value       = acc.lastName;
        document.getElementById("accEmail").value      = acc.email;
        document.getElementById("accPassword").value   = "";
        document.getElementById("accRole").value       = acc.role;
        document.getElementById("accVerified").checked = acc.verified;
    } else {
        document.getElementById("accEditEmail").value  = "";
        document.getElementById("accFirst").value      = "";
        document.getElementById("accLast").value       = "";
        document.getElementById("accEmail").value      = "";
        document.getElementById("accPassword").value   = "";
        document.getElementById("accRole").value       = "user";
        document.getElementById("accVerified").checked = false;
    }
}

function hideAccountForm() { document.getElementById("accountForm").classList.add("d-none"); }

function saveAccount() {
    const oldEmail = document.getElementById("accEditEmail").value;
    const first    = document.getElementById("accFirst").value.trim();
    const last     = document.getElementById("accLast").value.trim();
    const email    = document.getElementById("accEmail").value.trim();
    const password = document.getElementById("accPassword").value;
    const role     = document.getElementById("accRole").value;
    const verified = document.getElementById("accVerified").checked;
    const errEl    = document.getElementById("accError");
    errEl.textContent = "";

    if (!first || !last || !email) { errEl.textContent = "Name and email are required."; return; }

    if (oldEmail) {
        const acc = window.db.accounts.find(a => a.email === oldEmail);
        if (acc) {
            acc.firstName = first; acc.lastName = last; acc.email = email;
            if (password) acc.password = password;
            acc.role = role; acc.verified = verified;
        }
    } else {
        if (password.length < 6) { errEl.textContent = "Password must be at least 6 characters."; return; }
        if (window.db.accounts.find(a => a.email === email)) { errEl.textContent = "Email already exists."; return; }
        window.db.accounts.push({ firstName: first, lastName: last, email, password, role, verified });
    }

    saveToStorage();
    hideAccountForm();
    renderAccountsList();
    showToast("Account saved!");
}

function editAccount(i) { showAccountForm(i); }

function resetPassword(i) {
    const newPw = prompt("Enter new password (min 6 chars):");
    if (!newPw) return;
    if (newPw.length < 6) { showToast("Password too short.", "danger"); return; }
    window.db.accounts[i].password = newPw;
    saveToStorage();
    showToast("Password reset!");
}

function deleteAccount(i) {
    if (!confirm("Delete this account?")) return;
    window.db.accounts.splice(i, 1);
    saveToStorage();
    renderAccountsList();
    showToast("Account deleted.", "danger");
}

/* ========================= REQUESTS ========================= */

function renderMyRequests() {
    if (!currentUser) return;
    const isAdmin = currentUser.role === "admin";

    const visibleReqs = isAdmin
        ? window.db.requests
        : window.db.requests.filter(r =>
            r.employeeEmail === currentUser.username ||
            r.employeeEmail === currentUser.email
          );

    const el = document.getElementById("requestsContent");

    if (visibleReqs.length === 0) {
        el.innerHTML = `<p class="text-muted">No requests yet.</p>`;
        return;
    }

    const badgeMap = { Pending: "warning", Approved: "success", Rejected: "danger" };

    el.innerHTML = `
        <div class="table-responsive">
            <table class="table table-bordered table-hover">
                <thead class="table-dark">
                    <tr>
                        ${isAdmin ? "<th>Employee</th>" : ""}
                        <th>Date</th>
                        <th>Type</th>
                        <th>Items</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${visibleReqs.map(r => {
                        const realIndex = window.db.requests.indexOf(r);
                        const employeeCell = isAdmin ? `<td>${r.employeeEmail}</td>` : "";

                        let actionCell;
                        if (isAdmin) {
                            actionCell = r.status === "Pending"
                                ? `<td>
                                    <button class="btn btn-success btn-sm me-1" onclick="approveRequest(${realIndex})">Approve</button>
                                    <button class="btn btn-danger btn-sm" onclick="rejectRequest(${realIndex})">Reject</button>
                                   </td>`
                                : `<td class="text-muted fst-italic">${r.status}</td>`;
                        } else {
                            actionCell = r.status === "Pending"
                                ? `<td>
                                    <button class="btn btn-outline-danger btn-sm" onclick="deleteRequest(${realIndex})">Delete</button>
                                   </td>`
                                : `<td class="text-muted fst-italic">${r.status}</td>`;
                        }

                        return `
                            <tr>
                                ${employeeCell}
                                <td>${r.date}</td>
                                <td>${r.type}</td>
                                <td>${r.items.map(it => `${it.name} (×${it.qty})`).join(", ")}</td>
                                <td><span class="badge bg-${badgeMap[r.status] || 'secondary'}">${r.status}</span></td>
                                ${actionCell}
                            </tr>
                        `;
                    }).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function approveRequest(i) {
    window.db.requests[i].status = "Approved";
    saveToStorage();
    renderMyRequests();
    showToast("Request approved!");
}

function rejectRequest(i) {
    window.db.requests[i].status = "Rejected";
    saveToStorage();
    renderMyRequests();
    showToast("Request rejected.", "danger");
}

function deleteRequest(i) {
    if (!confirm("Delete this request?")) return;
    window.db.requests.splice(i, 1);
    saveToStorage();
    renderMyRequests();
    showToast("Request deleted.", "danger");
}

function openRequestModal() {
    document.getElementById("reqError").textContent = "";
    document.getElementById("reqItems").innerHTML = "";
    addRequestItem();
    const modal = new bootstrap.Modal(document.getElementById("requestModal"));
    modal.show();
}

function addRequestItem() {
    const container = document.getElementById("reqItems");
    const div = document.createElement("div");
    div.className = "d-flex gap-2 mb-2 align-items-center req-item";
    div.innerHTML = `
        <input type="text" class="form-control item-name" placeholder="Item name">
        <input type="number" class="form-control item-qty" value="1" min="1" style="width:80px">
        <button class="btn btn-outline-danger btn-sm" onclick="this.parentElement.remove()">×</button>
    `;
    container.appendChild(div);
}

function submitRequest() {
    const type    = document.getElementById("reqType").value;
    const itemEls = document.querySelectorAll(".req-item");
    const errEl   = document.getElementById("reqError");
    errEl.textContent = "";

    if (itemEls.length === 0) { errEl.textContent = "Add at least one item."; return; }

    const items = [];
    let valid = true;
    itemEls.forEach(el => {
        const name = el.querySelector(".item-name").value.trim();
        const qty  = el.querySelector(".item-qty").value;
        if (!name) { valid = false; return; }
        items.push({ name, qty: parseInt(qty) || 1 });
    });

    if (!valid || items.length === 0) { errEl.textContent = "All items must have a name."; return; }

    window.db.requests.push({
        type, items,
        status: "Pending",
        date: new Date().toLocaleDateString(),
        employeeEmail: currentUser.username || currentUser.email
    });
    saveToStorage();

    bootstrap.Modal.getInstance(document.getElementById("requestModal")).hide();
    showToast("Request submitted!");
    renderMyRequests();
}

/* ========================= HELPERS ========================= */

function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
}

/* ========================= INIT ========================= */

loadFromStorage();

// Restore session — try sessionStorage currentUser first, then decode token
const savedUser = sessionStorage.getItem("currentUser");
if (savedUser) {
    try {
        const user = JSON.parse(savedUser);
        setAuthState(true, user);
    } catch {
        sessionStorage.removeItem("currentUser");
    }
} else {
    const token = sessionStorage.getItem("authToken");
    if (token) {
        try {
            const payload = JSON.parse(atob(token.split(".")[1]));
            if (payload.exp && Date.now() / 1000 < payload.exp) {
                setAuthState(true, {
                    username: payload.username,
                    role: payload.role,
                    id: payload.id
                });
            } else {
                sessionStorage.removeItem("authToken");
            }
        } catch {
            sessionStorage.removeItem("authToken");
        }
    }
}

if (!window.location.hash) navigateTo("#/");
handleRouting();
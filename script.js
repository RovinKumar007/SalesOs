const API_URL = "http://localhost:3000/api/leads";

const statuses = [
    "Assigned",
    "Handled",
    "Quotation Sent",
    "Won",
    "Production",
    "Delivered",
    "Completed",
    "Lost"
];

let leads = [];
let pendingChange = null;
let isLoading = false;

const $ = id => document.getElementById(id);

/* =========================================
   API FUNCTIONS
========================================= */

async function apiRequest(url, options = {}) {
    try {
        const response = await fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                data.message ||
                data.error ||
                `Server error: ${response.status}`
            );
        }

        return data;

    } catch (error) {
        if (error instanceof TypeError) {
            throw new Error(
                "Backend connection failed. Please check that SalesOS Backend is running."
            );
        }

        throw error;
    }
}

/* =========================================
   LOAD LEADS FROM MYSQL
========================================= */

async function loadLeads() {
    try {
        isLoading = true;

        const data = await apiRequest(API_URL);

        const records = Array.isArray(data)
            ? data
            : data.leads || [];

        leads = records.map(lead => {
            const assignedDate =
                lead.date ||
                lead.assignedDate ||
                "";

            return {
                ...lead,

                id: String(lead.id),

                name: String(lead.name || "Unnamed Lead"),

                date: String(assignedDate).slice(0, 10),

                status: statuses.includes(lead.status)
                    ? lead.status
                    : "Assigned",

                tpsCode: lead.tpsCode || "",

                lossReason: lead.lossReason || "",

                lastUpdated:
                    lead.lastUpdated ||
                    lead.updatedAt ||
                    assignedDate,

                history: Array.isArray(lead.history)
                    ? lead.history.map(item => ({
                        ...item,

                        dateTime:
                            item.dateTime ||
                            item.date ||
                            "",

                        previousStatus:
                            item.previousStatus || "—",

                        newStatus:
                            item.newStatus || "—",

                        tpsCode:
                            item.tpsCode || "",

                        lossReason:
                            item.lossReason || ""
                    }))
                    : []
            };
        });

        renderAll();

    } catch (error) {
        console.error("Unable to load leads:", error);

        alert(error.message);

    } finally {
        isLoading = false;
    }
}

/* =========================================
   COMMON FUNCTIONS
========================================= */

function todayString() {
    const date = new Date();

    const localDate = new Date(
        date.getTime() -
        date.getTimezoneOffset() * 60000
    );

    return localDate.toISOString().slice(0, 10);
}

function getTimestamp() {
    return new Date().toISOString();
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(
        String(value).slice(0, 10) + "T00:00:00"
    );

    if (isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function formatDateTime(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (isNaN(date.getTime())) return value;

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function percentage(value, total) {
    if (!total) return 0;

    return Math.round((value / total) * 100);
}

function getLead(id) {
    return leads.find(
        lead => String(lead.id) === String(id)
    );
}

function countStatus(list, status) {
    return list.filter(
        lead => lead.status === status
    ).length;
}

/* =========================================
   DEFAULT DATES
========================================= */

$("monthPicker").value = todayString().slice(0, 7);
$("dayPicker").value = todayString();

$("analysisMonth").value = todayString().slice(0, 7);
$("analysisDay").value = todayString();

$("leadDate").value = todayString();

/* =========================================
   ADD NEW LEAD
========================================= */

$("leadForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const name = $("leadName").value.trim();
    const date = $("leadDate").value;

    if (!name || !date) {
        alert("Please enter lead name and assigned date.");
        return;
    }

    try {
        await apiRequest(API_URL, {
            method: "POST",
            body: JSON.stringify({
                name,
                date
            })
        });

        $("leadForm").reset();
        $("leadDate").value = todayString();

        await loadLeads();

        alert("Lead added successfully.");

    } catch (error) {
        console.error("Unable to add lead:", error);
        alert(error.message);
    }
});

/* =========================================
   DASHBOARD PERIOD FILTER
========================================= */

$("dashboardPeriod").addEventListener("change", function() {
    const daily = this.value === "daily";

    $("dayPicker").hidden = !daily;
    $("monthPicker").hidden = daily;

    renderDashboard();
});

$("monthPicker").addEventListener("change", renderDashboard);
$("dayPicker").addEventListener("change", renderDashboard);

/* =========================================
   ANALYSIS PERIOD FILTER
========================================= */

$("analysisPeriod").addEventListener("change", function() {
    const daily = this.value === "daily";

    $("analysisDay").hidden = !daily;
    $("analysisMonth").hidden = daily;

    renderAnalysis();
});

$("analysisMonth").addEventListener("change", renderAnalysis);
$("analysisDay").addEventListener("change", renderAnalysis);

/* =========================================
   GET DASHBOARD LEADS
========================================= */

function getDashboardLeads() {
    if ($("dashboardPeriod").value === "daily") {
        const selectedDate = $("dayPicker").value;

        return leads.filter(lead =>
            lead.date === selectedDate
        );
    }

    const selectedMonth = $("monthPicker").value;

    return leads.filter(lead =>
        lead.date &&
        lead.date.startsWith(selectedMonth)
    );
}

/* =========================================
   GET ANALYSIS LEADS
========================================= */

function getAnalysisLeads() {
    if ($("analysisPeriod").value === "daily") {
        const selectedDate = $("analysisDay").value;

        return leads.filter(lead =>
            lead.date === selectedDate
        );
    }

    const selectedMonth = $("analysisMonth").value;

    return leads.filter(lead =>
        lead.date &&
        lead.date.startsWith(selectedMonth)
    );
}

/* =========================================
   SALES FUNNEL COUNTS
========================================= */

function getFunnelCounts(list) {
    const assigned = list.length;

    const handled = list.filter(lead =>
        lead.status !== "Assigned"
    ).length;

    const quoted = list.filter(lead =>
        [
            "Quotation Sent",
            "Won",
            "Production",
            "Delivered",
            "Completed"
        ].includes(lead.status)
    ).length;

    const won = list.filter(lead =>
        [
            "Won",
            "Production",
            "Delivered",
            "Completed"
        ].includes(lead.status)
    ).length;

    const production = list.filter(lead =>
        [
            "Production",
            "Delivered",
            "Completed"
        ].includes(lead.status)
    ).length;

    const delivered = list.filter(lead =>
        ["Delivered", "Completed"].includes(lead.status)
    ).length;

    const completed = countStatus(list, "Completed");
    const lost = countStatus(list, "Lost");

    return {
        assigned,
        handled,
        quoted,
        won,
        production,
        delivered,
        completed,
        lost
    };
}

/* =========================================
   DASHBOARD
========================================= */

function renderDashboard() {
    const list = getDashboardLeads();
    const counts = getFunnelCounts(list);

    const total = counts.assigned;

    $("totalAssigned").textContent = total;
    $("totalWon").textContent = counts.won;
    $("totalLost").textContent = counts.lost;

    $("totalWonPercent").textContent =
        percentage(counts.won, total) +
        "% of assigned leads";

    // UPDATED: Display Loss Rate clearly
    $("totalLostPercent").textContent =
        percentage(counts.lost, total) +
        "% Loss Rate";

    $("topWinRate").textContent =
        percentage(counts.won, total) + "%";

    const dashboardStats = [
        {
            countId: "handledCount",
            percentId: "handledPercent",
            count: counts.handled
        },
        {
            countId: "quoteCount",
            percentId: "quotePercent",
            count: counts.quoted
        },
        {
            countId: "productionCount",
            percentId: "productionPercent",
            count: counts.production
        },
        {
            countId: "deliveredCount",
            percentId: "deliveredPercent",
            count: counts.delivered
        },
        {
            countId: "completedCount",
            percentId: "completedPercent",
            count: counts.completed
        }
    ];

    dashboardStats.forEach(item => {
        $(item.countId).textContent = item.count;

        $(item.percentId).textContent =
            percentage(item.count, total) +
            "% of assigned leads";
    });

    const score = total ? Math.round(
        percentage(counts.handled, total) * 0.25 +
        percentage(counts.quoted, total) * 0.25 +
        percentage(counts.won, total) * 0.25 +
        percentage(counts.completed, total) * 0.25
    ) : 0;

    $("score").innerHTML =
        `${score} <span>/100</span>`;

    $("scoreBar").style.width = `${score}%`;

    if (!total) {
        $("scoreMessage").textContent =
            "No leads recorded for this period.";
    } else if (score >= 80) {
        $("scoreMessage").textContent =
            "Excellent progress! Keep it going.";
    } else if (score >= 60) {
        $("scoreMessage").textContent =
            "Great work! Keep moving your leads forward.";
    } else if (score >= 40) {
        $("scoreMessage").textContent =
            "Good start. Focus on converting more leads.";
    } else {
        $("scoreMessage").textContent =
            "Let's work on moving more leads forward.";
    }
}

/* =========================================
   PERFORMANCE ANALYSIS
========================================= */

function renderAnalysis() {
    const list = getAnalysisLeads();
    const counts = getFunnelCounts(list);

    const total = counts.assigned;

    $("analysisAssigned").textContent = total;
    $("analysisWonCount").textContent = counts.won;
    $("analysisLostCount").textContent = counts.lost;

    $("analysisWonPercent").textContent =
        percentage(counts.won, total) +
        "% of assigned leads";

    $("analysisWinRate").textContent =
        percentage(counts.won, total) + "%";

    $("winRateExplanation").textContent =
        `${counts.won} won out of ${total} assigned leads.`;

    $("lossSummary").textContent =
        `${percentage(counts.lost, total)}% of assigned leads were lost.`;

    renderFunnelAnalysis(counts);
    renderLossAnalysis(list);
}

/* =========================================
   SALES CONVERSION FUNNEL
========================================= */

function renderFunnelAnalysis(counts) {
    const total = counts.assigned;

    const stages = [
        {
            name: "Assigned Leads",
            count: counts.assigned
        },
        {
            name: "Handled Leads",
            count: counts.handled
        },
        {
            name: "Quotations Sent",
            count: counts.quoted
        },
        {
            name: "Won Leads",
            count: counts.won
        },
        {
            name: "Moved to Production",
            count: counts.production
        },
        {
            name: "Material Delivered",
            count: counts.delivered
        },
        {
            name: "Work Complete",
            count: counts.completed
        },
        {
            name: "Lost Leads",
            count: counts.lost
        }
    ];

    $("funnelAnalysis").innerHTML = stages.map(stage => {
        const rate = percentage(stage.count, total);

        return `
            <div class="analysis-item">

                <div class="analysis-top">
                    <strong>${escapeHTML(stage.name)}</strong>
                    <strong>${rate}%</strong>
                </div>

                <div class="analysis-track">
                    <div
                        class="analysis-fill"
                        style="width:${rate}%"
                    ></div>
                </div>

                <small class="reason-assigned-rate">
                    ${stage.count} out of ${total} assigned leads
                </small>

            </div>
        `;
    }).join("");
}

/* =========================================
   LOSS REASON ANALYSIS
========================================= */

function renderLossAnalysis(list) {
    const lostLeads = list.filter(lead =>
        lead.status === "Lost"
    );

    const totalLost = lostLeads.length;
    const totalAssigned = list.length;

    const container = $("lossReasonList");

    container.innerHTML = "";

    if (!totalLost) {
        container.innerHTML = `
            <p class="empty-message">
                No lost leads recorded for this period.
            </p>
        `;
        return;
    }

    const reasonCounts = {};

    lostLeads.forEach(lead => {
        const reason =
            lead.lossReason || "Reason not recorded";

        reasonCounts[reason] =
            (reasonCounts[reason] || 0) + 1;
    });

    const sortedReasons = Object.entries(reasonCounts)
        .sort((a, b) => b[1] - a[1]);

    sortedReasons.forEach(([reason, count]) => {
        const rate = percentage(count, totalAssigned);

        const row = document.createElement("div");
        row.className = "loss-row";

        row.innerHTML = `
            <div class="loss-info">
                <span>${escapeHTML(reason)}</span>
            </div>

            <div class="loss-count">
                ${count} Leads
            </div>

            <strong class="loss-percent">
                ${rate}%
            </strong>

            <div class="loss-track">
                <div
                    class="loss-fill"
                    style="width:${rate}%"
                ></div>
            </div>
        `;

        container.appendChild(row);
    });
}

/* =========================================
   CHANGE LEAD STATUS
========================================= */

function changeStatus(id, newStatus) {
    const lead = getLead(id);

    if (!lead || !statuses.includes(newStatus)) return;

    if (lead.status === newStatus) return;

    pendingChange = {
        id: String(id),
        previousStatus: lead.status,
        newStatus
    };

    if (newStatus === "Won") {
        $("tpsCodeInput").value = lead.tpsCode || "";
        $("tpsModal").classList.add("show");
        return;
    }

    if (newStatus === "Lost") {
        $("lossReason").value = "";
        $("otherReason").value = "";
        $("otherReasonBox").hidden = true;

        $("lossModal").classList.add("show");
        return;
    }

    applyStatusChange(newStatus, lead.tpsCode || "", "");
}

/* =========================================
   UPDATE STATUS IN MYSQL
========================================= */

async function applyStatusChange(newStatus, tpsCode, lossReason) {
    if (!pendingChange) return;

    const lead = getLead(pendingChange.id);

    if (!lead) {
        pendingChange = null;
        closeModals();
        renderAll();
        return;
    }

    try {
        await apiRequest(
            `${API_URL}/${encodeURIComponent(lead.id)}/status`,
            {
                method: "PUT",
                body: JSON.stringify({
                    status: newStatus,
                    tpsCode: tpsCode || "",
                    lossReason: lossReason || ""
                })
            }
        );

        pendingChange = null;

        closeModals();

        await loadLeads();

    } catch (error) {
        console.error("Unable to update status:", error);
        alert(error.message);

        renderAll();
    }
}

/* =========================================
   TPS CODE MODAL
========================================= */

$("saveTps").addEventListener("click", function() {
    if (!pendingChange) return;

    const code = $("tpsCodeInput").value.trim();

    if (!code) {
        alert("Please enter the TPS code.");
        return;
    }

    applyStatusChange("Won", code, "");
});

$("cancelTps").addEventListener("click", function() {
    pendingChange = null;

    closeModals();
    renderAll();
});

/* =========================================
   LOSS REASON MODAL
========================================= */

$("lossReason").addEventListener("change", function() {
    $("otherReasonBox").hidden =
        this.value !== "Other";
});

$("saveLoss").addEventListener("click", function() {
    if (!pendingChange) return;

    const selected = $("lossReason").value;

    if (!selected) {
        alert("Please select a loss reason.");
        return;
    }

    let reason = selected;

    if (selected === "Other") {
        reason = $("otherReason").value.trim();

        if (!reason) {
            alert("Please write the reason.");
            return;
        }
    }

    applyStatusChange("Lost", "", reason);
});

$("cancelLoss").addEventListener("click", function() {
    pendingChange = null;

    closeModals();
    renderAll();
});

/* =========================================
   CLOSE MODALS
========================================= */

function closeModals() {
    document.querySelectorAll(".modal").forEach(modal => {
        modal.classList.remove("show");
    });
}

/* =========================================
   DATA & ACTIVITY PAGE
========================================= */

function renderDataPage() {
    const tbody = $("dataTableBody");

    const search = $("searchLeads").value
        .trim()
        .toLowerCase();

    const selectedStatus = $("statusFilter").value;

    tbody.innerHTML = "";

    const list = leads.filter(lead => {
        const name = String(lead.name || "").toLowerCase();
        const code = String(lead.tpsCode || "").toLowerCase();

        const matchesSearch =
            name.includes(search) ||
            code.includes(search);

        const matchesStatus =
            !selectedStatus ||
            lead.status === selectedStatus;

        return matchesSearch && matchesStatus;

    }).sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || ""))
    );

    if (!list.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-message">
                    No matching leads found.
                </td>
            </tr>
        `;
    }

    list.forEach(lead => {
        const tr = document.createElement("tr");

        tr.innerHTML = `
            <td>${escapeHTML(lead.name)}</td>

            <td>${escapeHTML(formatDate(lead.date))}</td>

            <td>
                <select data-status-id="${escapeHTML(lead.id)}">
                    ${statuses.map(status => `
                        <option
                            value="${escapeHTML(status)}"
                            ${status === lead.status ? "selected" : ""}
                        >
                            ${escapeHTML(status)}
                        </option>
                    `).join("")}
                </select>
            </td>

            <td>${escapeHTML(lead.tpsCode || "—")}</td>

            <td>${escapeHTML(formatDateTime(lead.lastUpdated))}</td>

            <td>${escapeHTML(lead.lossReason || "—")}</td>

            <td class="action-cell">
                <button
                    class="view-btn"
                    data-view-id="${escapeHTML(lead.id)}"
                >
                    View Details
                </button>

                <button
                    class="delete-btn"
                    data-delete-id="${escapeHTML(lead.id)}"
                >
                    Delete
                </button>
            </td>
        `;

        tbody.appendChild(tr);
    });

    $("dataLeadCount").textContent =
        `${list.length} Leads`;
}

$("searchLeads").addEventListener("input", renderDataPage);
$("statusFilter").addEventListener("change", renderDataPage);

/* =========================================
   VIEW LEAD DETAILS
========================================= */

function viewDetails(id) {
    const lead = getLead(id);

    if (!lead) return;

    $("leadDetailsContent").innerHTML = `
        <div class="detail-grid">

            <div class="detail-item">
                <small>Lead Name</small>
                ${escapeHTML(lead.name)}
            </div>

            <div class="detail-item">
                <small>Assigned Date</small>
                ${escapeHTML(formatDate(lead.date))}
            </div>

            <div class="detail-item">
                <small>Current Status</small>
                ${escapeHTML(lead.status)}
            </div>

            <div class="detail-item">
                <small>TPS Code</small>
                ${escapeHTML(lead.tpsCode || "—")}
            </div>

            <div class="detail-item">
                <small>Last Updated</small>
                ${escapeHTML(formatDateTime(lead.lastUpdated))}
            </div>

            <div class="detail-item">
                <small>Loss Reason</small>
                ${escapeHTML(lead.lossReason || "—")}
            </div>

        </div>
    `;

    const history = [...(lead.history || [])].reverse();

    if (history.length) {
        $("leadActivityContent").innerHTML = history.map(item => `
            <div class="history-item">

                <strong>
                    ${escapeHTML(item.previousStatus || "—")}
                    → ${escapeHTML(item.newStatus || "—")}
                </strong>

                <small>
                    Updated: ${escapeHTML(formatDateTime(item.dateTime))}
                </small>

                ${item.tpsCode
                    ? `<small>TPS Code: ${escapeHTML(item.tpsCode)}</small>`
                    : ""}

                ${item.lossReason
                    ? `<small>Loss Reason: ${escapeHTML(item.lossReason)}</small>`
                    : ""}

            </div>
        `).join("");

    } else {
        $("leadActivityContent").innerHTML = `
            <p class="empty-message">
                No activity history available for this lead.
            </p>
        `;
    }

    $("detailsModal").classList.add("show");
}

$("closeDetails").addEventListener("click", closeModals);

/* =========================================
   DELETE LEAD FROM MYSQL
========================================= */

async function deleteLead(id) {
    const lead = getLead(id);

    if (!lead) return;

    if (!confirm(`Delete "${lead.name}" permanently?`)) {
        return;
    }

    try {
        await apiRequest(
            `${API_URL}/${encodeURIComponent(lead.id)}`,
            {
                method: "DELETE"
            }
        );

        await loadLeads();

        alert("Lead deleted successfully.");

    } catch (error) {
        console.error("Unable to delete lead:", error);
        alert(error.message);
    }
}

/* =========================================
   STATUS DROPDOWN EVENT
========================================= */

document.addEventListener("change", function(event) {
    const id = event.target.dataset.statusId;

    if (id) {
        changeStatus(id, event.target.value);
    }
});

/* =========================================
   VIEW AND DELETE BUTTON EVENTS
========================================= */

document.addEventListener("click", function(event) {
    const viewId = event.target.dataset.viewId;
    const deleteId = event.target.dataset.deleteId;

    if (viewId) {
        viewDetails(viewId);
    }

    if (deleteId) {
        deleteLead(deleteId);
    }
});

/* =========================================
   NAVIGATION
========================================= */

document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", function(event) {
        event.preventDefault();

        document.querySelectorAll(".nav-link").forEach(item => {
            item.classList.remove("active");
        });

        this.classList.add("active");

        const selectedPage = this.dataset.page;

        $("dashboardPage").hidden =
            selectedPage !== "dashboard";

        $("dataPage").hidden =
            selectedPage !== "data";

        $("analysisPage").hidden =
            selectedPage !== "analysis";

        if (selectedPage === "dashboard") {
            renderDashboard();
        }

        if (selectedPage === "data") {
            renderDataPage();
        }

        if (selectedPage === "analysis") {
            renderAnalysis();
        }
    });
});

/* =========================================
   REFRESH ALL PAGES
========================================= */

function renderAll() {
    renderDashboard();
    renderDataPage();
    renderAnalysis();
}

/* =========================================
   START APPLICATION
========================================= */

loadLeads();
/* ── Student / Parent Portal logic ──────────────────────────── */

let currentStudent = null;

function lookupStudent() {
  const rawId = document.getElementById('searchId').value.trim().toUpperCase();
  const student = DB.getStudent(rawId);

  document.getElementById('notFound').classList.add('hidden');
  document.getElementById('portalResults').classList.add('hidden');

  if (!student) {
    document.getElementById('notFound').classList.remove('hidden');
    return;
  }

  currentStudent = student;

  // populate year filter
  const years = [...new Set(DB.getStudentResults(student.id).map(r => r.year))].sort((a,b) => b-a);
  const yearSel = document.getElementById('pYearFilter');
  yearSel.innerHTML = '<option value="">All Years</option>' +
    years.map(y => `<option value="${y}">${y}</option>`).join('');

  document.getElementById('pStudentName').textContent = student.name;
  document.getElementById('pStudentMeta').textContent = `ID: ${student.id}  ·  ${student.className}`;

  document.getElementById('portalResults').classList.remove('hidden');
  renderPortalResults();
  renderFeeSlip();
}

function renderPortalResults() {
  if (!currentStudent) return;
  const term = document.getElementById('pTermFilter').value;
  const year = parseInt(document.getElementById('pYearFilter').value) || undefined;

  const allResults = DB.getStudentResults(currentStudent.id, term || undefined, year)
    .filter(r => r.published);

  if (!allResults.length) {
    document.getElementById('academicSlip').innerHTML =
      `<div class="card"><p class="text-muted">No published results found for the selected filter.</p></div>`;
    return;
  }

  // group by term+year
  const groups = {};
  for (const r of allResults) {
    const key = `${r.term} ${r.year}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  }

  let html = '';
  for (const [label, results] of Object.entries(groups)) {
    const avg  = Grading.avgPercent(results);
    const gpa  = Grading.getGPA(results);
    const ovGrade = Grading.getGrade(avg);
    const pos  = Grading.classPosition(currentStudent.id, results[0].term, results[0].year, currentStudent.classId);

    html += `<div class="slip" style="margin-bottom:1.25rem">
      <div class="slip__header">
        <h3>Academic Report — ${label}</h3>
        <div class="slip__meta">
          <span>${currentStudent.className}</span>
          <span>Class Position: <strong>#${pos}</strong></span>
        </div>
      </div>
      <div class="slip__body">
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>Points</th><th>Remark</th></tr>
            </thead>
            <tbody>
              ${results.map(r => `<tr>
                <td>${r.subject}</td>
                <td>${r.marks} / ${r.total}</td>
                <td>${r.percent}%</td>
                <td><span class="badge badge-${r.grade}">${r.grade}</span></td>
                <td>${Grading.getPoints(r.grade)}</td>
                <td>${remark(r.grade)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="slip__summary">
          <div class="slip__stat"><strong>${avg}%</strong><small>Average</small></div>
          <div class="slip__stat"><strong>${gpa}</strong><small>GPA</small></div>
          <div class="slip__stat"><strong>#${pos}</strong><small>Position</small></div>
          <div class="slip__stat">
            <strong><span class="badge badge-${ovGrade}" style="font-size:.95rem">${ovGrade}</span></strong>
            <small>Overall</small>
          </div>
          <div class="slip__stat">
            <strong><span class="badge badge-${Grading.getStatus(ovGrade)}">${Grading.getStatus(ovGrade)}</span></strong>
            <small>Status</small>
          </div>
        </div>
      </div>
    </div>`;
  }
  document.getElementById('academicSlip').innerHTML = html;
}

function renderFeeSlip() {
  if (!currentStudent) return;
  const fee = Fees.summary(currentStudent.id);

  const statusColor = fee.status === 'PAID' ? 'var(--success)' : fee.status === 'PARTIAL' ? 'var(--warn)' : 'var(--danger)';
  const pctPaid = fee.totalDue > 0 ? Math.min(100, Math.round((fee.totalPaid / fee.totalDue) * 100)) : 0;

  document.getElementById('feeSlipBody').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;margin-bottom:1rem">
      <span class="badge badge-${fee.status}" style="font-size:.9rem;padding:.35rem .9rem">${fee.status}</span>
      <span class="text-muted">${pctPaid}% paid</span>
    </div>

    <!-- Progress bar -->
    <div style="height:10px;background:var(--border);border-radius:99px;margin-bottom:1.25rem;overflow:hidden">
      <div style="height:100%;width:${pctPaid}%;background:${statusColor};border-radius:99px;transition:width .5s"></div>
    </div>

    <div class="fees-card">
      <div class="fees-row"><span>Term Fee</span><strong>TZS ${fmt(fee.totalDue)}</strong></div>
      <div class="fees-row"><span>Total Paid</span><strong style="color:var(--success)">TZS ${fmt(fee.totalPaid)}</strong></div>
      <div class="fees-row balance ${fee.balance <= 0 ? 'clear' : ''}">
        <span>${fee.balance <= 0 ? '✅ Fully Settled' : '⚠ Outstanding Balance'}</span>
        <strong>TZS ${fmt(Math.max(0, fee.balance))}</strong>
      </div>
    </div>

    ${fee.payments.length ? `
    <div style="margin-top:1rem">
      <div style="font-size:.8rem;font-weight:700;color:var(--ink-muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:.5rem">Payment History</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Amount (TZS)</th><th>Note</th></tr></thead>
          <tbody>
            ${fee.payments.map(p=>`<tr><td>${p.date}</td><td>${fmt(p.amount)}</td><td>${p.note||'—'}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>` : ''}

    ${fee.balance > 0 ? `<div class="alert alert-warn" style="margin-top:1rem">
      Please pay <strong>TZS ${fmt(fee.balance)}</strong> to clear your balance. Contact the school bursar for payment options.
    </div>` : `<div class="alert alert-success" style="margin-top:1rem">
      Your fees are fully paid for this term. Thank you!
    </div>`}
  `;
}

function remark(grade) {
  return { A:'Excellent', B:'Good', C:'Average', D:'Below Average', F:'Fail — Retake' }[grade] || '';
}

function fmt(n) { return (n||0).toLocaleString(); }

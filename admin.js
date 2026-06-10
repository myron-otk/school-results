/* ── Admin panel logic ───────────────────────────────────────── */

const ADMIN_PIN = '1234';

/* ── Auth ─────────────────────────────────────────────────── */
function checkPin() {
  const pin = document.getElementById('pinInput').value;
  if (pin === ADMIN_PIN) {
    sessionStorage.setItem('adminUnlocked', '1');
    document.getElementById('lockScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    initAdmin();
  } else {
    document.getElementById('pinError').classList.remove('hidden');
    document.getElementById('pinInput').value = '';
  }
}

function lockAdmin() {
  sessionStorage.removeItem('adminUnlocked');
  location.reload();
}

/* ── Tab navigation ──────────────────────────────────────── */
function showTab(name, btn) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  btn.classList.add('active');
  if (name === 'results')  populateStudentSelects();
  if (name === 'fees')     initFeesTab();
  if (name === 'publish')  renderPublished();
  if (name === 'students') renderStudentsTable();
}

/* ── Init ──────────────────────────────────────────────────── */
function initAdmin() {
  renderStats();
  renderStudentsTable();
  populateStudentSelects();
  populateClassFilter();
  // default fee date to today
  document.getElementById('feeDate').value = new Date().toISOString().split('T')[0];
}

function renderStats() {
  const students = DB.getStudents();
  const results  = DB.getResults();
  const fees     = students.map(s => Fees.summary(s.id));
  const totalDue = fees.reduce((a,f) => a + (f?.totalDue||0), 0);
  const paid     = fees.reduce((a,f) => a + (f?.totalPaid||0), 0);
  const html = [
    { val: students.length,  lbl: 'Students' },
    { val: [...new Set(students.map(s=>s.classId))].length, lbl: 'Classes' },
    { val: results.filter(r=>r.published).length, lbl: 'Published Results' },
    { val: 'TZS ' + fmt(paid), lbl: 'Fees Collected' },
    { val: 'TZS ' + fmt(totalDue - paid), lbl: 'Outstanding' },
  ].map(x => `<div class="stat-box"><div class="stat-box__val">${x.val}</div><div class="stat-box__lbl">${x.lbl}</div></div>`).join('');
  document.getElementById('statsRow').innerHTML = html;
}

/* ── Students table ────────────────────────────────────────── */
function renderStudentsTable() {
  const tbody = document.querySelector('#studentsTable tbody');
  tbody.innerHTML = DB.getStudents().map(s => {
    const fee = Fees.summary(s.id);
    return `<tr>
      <td><code>${s.id}</code></td>
      <td><strong>${s.name}</strong></td>
      <td>${s.className}</td>
      <td>${fmt(s.termFee)}</td>
      <td><span class="badge badge-${fee.status}">${fee.status}</span></td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="openStudentModal('${s.id}')">Edit</button>
        <button class="btn btn-danger btn-sm" onclick="deleteStudent('${s.id}')">Delete</button>
      </td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" class="text-center text-muted">No students yet.</td></tr>';
  renderStats();
}

/* ── Student modal ──────────────────────────────────────────── */
function openStudentModal(id) {
  const modal = document.getElementById('studentModal');
  modal.style.display = 'flex';
  clearStudentForm();
  if (id) {
    const s = DB.getStudent(id);
    document.getElementById('modalTitle').textContent = 'Edit Student';
    document.getElementById('stuId').value       = s.id;
    document.getElementById('stuId').disabled    = true;
    document.getElementById('stuName').value     = s.name;
    document.getElementById('stuClassId').value  = s.classId;
    document.getElementById('stuClassName').value= s.className;
    document.getElementById('stuFee').value      = s.termFee;
    document.getElementById('stuEditId').value   = s.id;
  } else {
    document.getElementById('modalTitle').textContent = 'Add Student';
    document.getElementById('stuId').disabled = false;
  }
}

function closeStudentModal() {
  document.getElementById('studentModal').style.display = 'none';
  clearStudentForm();
}

function clearStudentForm() {
  ['stuId','stuName','stuClassId','stuClassName','stuFee','stuEditId'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('stuError').classList.add('hidden');
  document.getElementById('stuId').disabled = false;
}

function saveStudent() {
  const id        = document.getElementById('stuId').value.trim().toUpperCase();
  const name      = document.getElementById('stuName').value.trim();
  const classId   = document.getElementById('stuClassId').value.trim().toUpperCase();
  const className = document.getElementById('stuClassName').value.trim();
  const termFee   = parseFloat(document.getElementById('stuFee').value);
  const editId    = document.getElementById('stuEditId').value;

  const errEl = document.getElementById('stuError');
  if (!id || !name || !classId || !className || isNaN(termFee)) {
    errEl.textContent = 'All fields are required.'; errEl.classList.remove('hidden'); return;
  }

  if (editId) {
    DB.updateStudent(editId, { name, classId, className, termFee });
  } else {
    if (DB.getStudent(id)) {
      errEl.textContent = 'Student ID already exists.'; errEl.classList.remove('hidden'); return;
    }
    DB.addStudent({ id, name, classId, className, termFee, year: new Date().getFullYear() });
  }

  closeStudentModal();
  renderStudentsTable();
  populateStudentSelects();
  populateClassFilter();
}

function deleteStudent(id) {
  if (!confirm(`Delete student ${id} and all their records?`)) return;
  DB.deleteStudent(id);
  renderStudentsTable();
  populateStudentSelects();
}

/* ── Results tab ────────────────────────────────────────────── */
function populateStudentSelects() {
  const students = DB.getStudents();
  const opts = students.map(s => `<option value="${s.id}">${s.id} — ${s.name}</option>`).join('');
  document.getElementById('resStudent').innerHTML = opts;
  renderResultsForStudent();
}

function loadStudentSubjects() { renderResultsForStudent(); }

function calcGrade() {
  const marks   = parseFloat(document.getElementById('resMarks').value);
  const total   = parseFloat(document.getElementById('resTotal').value) || 100;
  const preview = document.getElementById('gradePreview');
  if (isNaN(marks)) { preview.classList.add('hidden'); return; }
  const pct   = Math.round((marks / total) * 100);
  const grade = Grading.getGrade(pct);
  const pts   = Grading.getPoints(grade);
  preview.classList.remove('hidden');
  preview.innerHTML = `<strong>${pct}%</strong> → Grade <strong>${grade}</strong> (${pts} pts) — ${Grading.getStatus(grade)}`;
  preview.className = `alert ${grade === 'F' ? 'alert-danger' : grade === 'D' ? 'alert-warn' : 'alert-success'}`;
}

function saveResult() {
  const studentId = document.getElementById('resStudent').value;
  const subject   = document.getElementById('resSubject').value.trim();
  const marks     = parseFloat(document.getElementById('resMarks').value);
  const total     = parseFloat(document.getElementById('resTotal').value) || 100;
  const term      = document.getElementById('resTerm').value;
  const year      = parseInt(document.getElementById('resYear').value);
  const student   = DB.getStudent(studentId);

  if (!subject || isNaN(marks)) { alert('Fill in subject and marks.'); return; }
  if (marks > total) { alert('Marks cannot exceed total.'); return; }

  const percent = Math.round((marks / total) * 100);
  const grade   = Grading.getGrade(percent);

  DB.upsertResult({
    id: genId('R'), studentId, classId: student.classId,
    subject, marks, total, percent, grade, term, year, published: false
  });

  document.getElementById('resSubject').value = '';
  document.getElementById('resMarks').value = '';
  document.getElementById('gradePreview').classList.add('hidden');
  renderResultsForStudent();
  renderStats();
}

function renderResultsForStudent() {
  const studentId = document.getElementById('resStudent').value;
  const term      = document.getElementById('filterTerm').value;
  if (!studentId) return;
  const student   = DB.getStudent(studentId);
  const results   = DB.getStudentResults(studentId, term || undefined);
  document.getElementById('resStudentName').textContent = student ? `— ${student.name}` : '';

  const unpublished = results.filter(r => !r.published);
  document.getElementById('publishBtn').classList.toggle('hidden', unpublished.length === 0);

  const html = results.length ? `
    <table>
      <thead><tr><th>Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>GPA</th><th>Term</th><th>Status</th><th></th></tr></thead>
      <tbody>${results.map(r => `
        <tr>
          <td>${r.subject}</td>
          <td>${r.marks}/${r.total}</td>
          <td>${r.percent}%</td>
          <td><span class="badge badge-${r.grade}">${r.grade}</span></td>
          <td>${Grading.getPoints(r.grade)}</td>
          <td>${r.term} ${r.year}</td>
          <td><span class="badge badge-${r.published ? 'PASS' : 'PARTIAL'}">${r.published ? 'Published' : 'Draft'}</span></td>
          <td><button class="btn btn-danger btn-sm" onclick="delResult('${r.id}')">✕</button></td>
        </tr>`).join('')}
      </tbody>
    </table>` : '<p class="text-muted">No results yet for this student.</p>';

  document.getElementById('studentResultsTable').innerHTML = html;
}

function delResult(id) {
  if (!confirm('Delete this result?')) return;
  DB.deleteResult(id); renderResultsForStudent(); renderStats();
}

function publishForStudent() {
  const studentId = document.getElementById('resStudent').value;
  const term      = document.getElementById('resTerm').value;
  const year      = parseInt(document.getElementById('resYear').value);
  DB.publishResults(term, year, null); // publish all for that term
  renderResultsForStudent(); renderStats();
  alert(`Results published for ${term} ${year}!`);
}

/* ── Published results tab ──────────────────────────────────── */
function populateClassFilter() {
  const classes = [...new Set(DB.getStudents().map(s => s.classId))];
  const sel = document.getElementById('pubFilterClass');
  sel.innerHTML = '<option value="">All Classes</option>' +
    classes.map(c => {
      const s = DB.getStudents().find(x => x.classId === c);
      return `<option value="${c}">${s?.className || c}</option>`;
    }).join('');
}

function renderPublished() {
  const filterClass = document.getElementById('pubFilterClass').value;
  const filterTerm  = document.getElementById('pubFilterTerm').value;
  const students    = DB.getStudents().filter(s => !filterClass || s.classId === filterClass);
  let html = '';

  const classes = [...new Set(students.map(s => s.classId))];
  for (const classId of classes) {
    const classStudents = students.filter(s => s.classId === classId);
    const className = classStudents[0]?.className || classId;

    // collect unique terms
    const terms = [...new Set(DB.getResults()
      .filter(r => r.classId === classId && r.published && (!filterTerm || r.term === filterTerm))
      .map(r => `${r.term} ${r.year}`))];

    for (const termLabel of terms) {
      const [term, yr] = termLabel.split(' ');
      const year = parseInt(yr);
      const rows = classStudents.map(stu => {
        const results = DB.getStudentResults(stu.id, term, year).filter(r=>r.published);
        if (!results.length) return null;
        const avg  = Grading.avgPercent(results);
        const gpa  = Grading.getGPA(results);
        const pos  = Grading.classPosition(stu.id, term, year, classId);
        return { stu, results, avg, gpa, pos };
      }).filter(Boolean).sort((a,b) => b.avg - a.avg);

      if (!rows.length) continue;

      html += `<div class="slip" style="margin-bottom:1.5rem">
        <div class="slip__header">
          <h3>${className} — ${term} ${year}</h3>
          <div class="slip__meta"><span>${rows.length} students</span></div>
        </div>
        <div class="slip__body">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th><th>Student ID</th><th>Name</th>
                  ${[...new Set(rows.flatMap(r=>r.results.map(x=>x.subject)))].map(s=>`<th>${s}</th>`).join('')}
                  <th>Avg%</th><th>GPA</th><th>Overall</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((row, i) => {
                  const subjectCols = [...new Set(rows.flatMap(r=>r.results.map(x=>x.subject)))];
                  return `<tr>
                    <td>${i+1}</td>
                    <td><code>${row.stu.id}</code></td>
                    <td>${row.stu.name}</td>
                    ${subjectCols.map(sub => {
                      const r = row.results.find(x=>x.subject===sub);
                      return r ? `<td><span class="badge badge-${r.grade}">${r.grade}</span> <small>${r.percent}%</small></td>` : '<td>—</td>';
                    }).join('')}
                    <td><strong>${row.avg}%</strong></td>
                    <td>${row.gpa}</td>
                    <td><span class="badge badge-${Grading.getGrade(row.avg)}">${Grading.getGrade(row.avg)}</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
    }
  }

  document.getElementById('publishedResults').innerHTML = html || '<p class="text-muted">No published results yet. Publish results from the "Enter Results" tab.</p>';
}

/* ── Fees tab ───────────────────────────────────────────────── */
function initFeesTab() {
  const students = DB.getStudents();
  const opts = students.map(s => `<option value="${s.id}">${s.id} — ${s.name}</option>`).join('');
  document.getElementById('feeStudent').innerHTML = opts;
  renderFeePreview();
  renderAllFees();
}

function renderFeePreview() {
  const studentId = document.getElementById('feeStudent').value;
  const amount    = parseFloat(document.getElementById('feeAmount').value) || 0;
  if (!studentId) return;
  const student   = DB.getStudent(studentId);
  const fee       = Fees.summary(studentId);
  document.getElementById('feeStudentName').textContent = `— ${student?.name}`;

  const projBalance = fee.balance - amount;
  const projStatus  = projBalance <= 0 ? 'PAID' : amount > 0 ? 'PARTIAL' : fee.status;

  document.getElementById('feeSummaryBox').innerHTML = `
    <div class="fees-card">
      <div class="fees-row"><span>Term Fee</span><strong>TZS ${fmt(fee.totalDue)}</strong></div>
      <div class="fees-row"><span>Total Paid</span><strong style="color:var(--success)">TZS ${fmt(fee.totalPaid)}</strong></div>
      ${amount > 0 ? `<div class="fees-row"><span>+ This Payment</span><strong style="color:var(--accent)">TZS ${fmt(amount)}</strong></div>` : ''}
      <div class="fees-row balance ${projBalance <= 0 ? 'clear' : ''}">
        <span>Balance After</span>
        <strong>TZS ${fmt(Math.max(0, projBalance))}</strong>
      </div>
    </div>
    <div class="mt-sm">
      <span class="badge badge-${projStatus}">${projStatus}</span>
    </div>`;

  // history
  const hist = fee.payments;
  document.getElementById('feeHistoryTable').innerHTML = hist.length ? `
    <table>
      <thead><tr><th>Date</th><th>Amount (TZS)</th><th>Note</th><th></th></tr></thead>
      <tbody>${hist.map(p=>`<tr>
        <td>${p.date}</td>
        <td>${fmt(p.amount)}</td>
        <td>${p.note||'—'}</td>
        <td><button class="btn btn-danger btn-sm" onclick="deleteFeeRecord('${p.id}')">✕</button></td>
      </tr>`).join('')}</tbody>
    </table>` : '<p class="text-muted">No payments recorded yet.</p>';
}

function savePayment() {
  const studentId = document.getElementById('feeStudent').value;
  const amount    = parseFloat(document.getElementById('feeAmount').value);
  const date      = document.getElementById('feeDate').value;
  const note      = document.getElementById('feeNote').value.trim();
  if (!studentId || isNaN(amount) || amount <= 0 || !date) { alert('Fill in student, amount and date.'); return; }
  DB.addPayment({ id: genId('F'), studentId, type:'payment', amount, date, note });
  document.getElementById('feeAmount').value = '';
  document.getElementById('feeNote').value   = '';
  renderFeePreview(); renderAllFees(); renderStats();
}

function deleteFeeRecord(id) {
  if (!confirm('Delete this payment record?')) return;
  DB.deleteFee(id); renderFeePreview(); renderAllFees(); renderStats();
}

function renderAllFees() {
  const tbody = document.querySelector('#allFeesTable tbody');
  tbody.innerHTML = DB.getStudents().map(s => {
    const fee = Fees.summary(s.id);
    return `<tr>
      <td><code>${s.id}</code></td>
      <td>${s.name}</td>
      <td>${s.className}</td>
      <td>${fmt(fee.totalDue)}</td>
      <td style="color:var(--success)">${fmt(fee.totalPaid)}</td>
      <td style="color:${fee.balance>0?'var(--danger)':'var(--success)'}"><strong>${fmt(Math.max(0,fee.balance))}</strong></td>
      <td><span class="badge badge-${fee.status}">${fee.status}</span></td>
    </tr>`;
  }).join('');
}

/* ── Util ────────────────────────────────────────────────────── */
function fmt(n) { return (n||0).toLocaleString(); }

/* ── Auto-unlock if session active ──────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
  if (sessionStorage.getItem('adminUnlocked') === '1') {
    document.getElementById('lockScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    initAdmin();
  }
  document.getElementById('pinInput').focus?.();
});

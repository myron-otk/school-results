/* ── EduTrack Data Store ───────────────────────────────────────
   All data lives in localStorage so it persists across pages.
   Keys: edutrack_students | edutrack_results | edutrack_fees
──────────────────────────────────────────────────────────────── */

const DB = {
  /* ── helpers ── */
  _get(key)       { return JSON.parse(localStorage.getItem(key) || 'null'); },
  _set(key, val)  { localStorage.setItem(key, JSON.stringify(val)); },

  /* ── students ── */
  getStudents()   { return this._get('edutrack_students') || defaultData.students; },
  saveStudents(s) { this._set('edutrack_students', s); },

  addStudent(stu) {
    const list = this.getStudents();
    list.push(stu); this.saveStudents(list);
  },
  updateStudent(id, updates) {
    const list = this.getStudents().map(s => s.id === id ? {...s, ...updates} : s);
    this.saveStudents(list);
  },
  deleteStudent(id) {
    this.saveStudents(this.getStudents().filter(s => s.id !== id));
    // also delete their results & fees
    this._set('edutrack_results', this.getResults().filter(r => r.studentId !== id));
    this._set('edutrack_fees', this.getFees().filter(f => f.studentId !== id));
  },
  getStudent(id)  { return this.getStudents().find(s => s.id === id); },

  /* ── results ── */
  getResults()    { return this._get('edutrack_results') || defaultData.results; },
  saveResults(r)  { this._set('edutrack_results', r); },

  getStudentResults(studentId, term, year) {
    return this.getResults().filter(r =>
      r.studentId === studentId &&
      (!term || r.term === term) &&
      (!year || r.year === year)
    );
  },
  upsertResult(result) {
    let list = this.getResults();
    const idx = list.findIndex(r =>
      r.studentId === result.studentId &&
      r.subject   === result.subject &&
      r.term      === result.term &&
      r.year      === result.year
    );
    if (idx >= 0) list[idx] = result; else list.push(result);
    this.saveResults(list);
  },
  deleteResult(id) { this.saveResults(this.getResults().filter(r => r.id !== id)); },
  publishResults(term, year, classId) {
    const list = this.getResults().map(r => {
      if (r.term === term && r.year === year && (!classId || r.classId === classId))
        return { ...r, published: true };
      return r;
    });
    this.saveResults(list);
  },

  /* ── fees ── */
  getFees()       { return this._get('edutrack_fees') || defaultData.fees; },
  saveFees(f)     { this._set('edutrack_fees', f); },

  getStudentFees(studentId) { return this.getFees().filter(f => f.studentId === studentId); },
  addPayment(record)  {
    const list = this.getFees(); list.push(record); this.saveFees(list);
  },
  deleteFee(id) { this.saveFees(this.getFees().filter(f => f.id !== id)); },
};

/* ── Grade helpers ─────────────────────────────────────────── */
const Grading = {
  getGrade(pct) {
    if (pct >= 75) return 'A';
    if (pct >= 60) return 'B';
    if (pct >= 50) return 'C';
    if (pct >= 40) return 'D';
    return 'F';
  },
  getPoints(grade) {
    return { A:5, B:4, C:3, D:2, F:0 }[grade] ?? 0;
  },
  getGPA(results) {
    if (!results.length) return '0.00';
    const pts = results.map(r => Grading.getPoints(r.grade));
    return (pts.reduce((a,b)=>a+b,0)/pts.length).toFixed(2);
  },
  getStatus(grade) { return grade === 'F' ? 'FAIL' : 'PASS'; },
  avgPercent(results) {
    if (!results.length) return 0;
    return Math.round(results.reduce((a,r) => a + r.percent, 0) / results.length);
  },
  classPosition(studentId, term, year, classId) {
    const allStudents = DB.getStudents().filter(s => s.classId === classId);
    const avgs = allStudents.map(s => ({
      id: s.id,
      avg: Grading.avgPercent(DB.getStudentResults(s.id, term, year))
    })).sort((a,b) => b.avg - a.avg);
    const pos = avgs.findIndex(x => x.id === studentId);
    return pos >= 0 ? pos + 1 : '-';
  }
};

/* ── Fee helpers ────────────────────────────────────────────── */
const Fees = {
  summary(studentId) {
    const student = DB.getStudent(studentId);
    if (!student) return null;
    const totalDue  = student.termFee || 0;
    const payments  = DB.getStudentFees(studentId).filter(f => f.type === 'payment');
    const totalPaid = payments.reduce((a,f) => a + f.amount, 0);
    const balance   = totalDue - totalPaid;
    const status    = balance <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'UNPAID';
    return { totalDue, totalPaid, balance, status, payments };
  }
};

/* ── Seed data ─────────────────────────────────────────────── */
const defaultData = {
  students: [
    { id:'STU001', name:'Amina Hassan',   classId:'F1', className:'Form 1 East', termFee:150000, year:2024 },
    { id:'STU002', name:'Brian Mwangi',   classId:'F1', className:'Form 1 East', termFee:150000, year:2024 },
    { id:'STU003', name:'Celia Oduya',    classId:'F2', className:'Form 2 West', termFee:160000, year:2024 },
    { id:'STU004', name:'Daniel Kimani',  classId:'F2', className:'Form 2 West', termFee:160000, year:2024 },
    { id:'STU005', name:'Esther Mwamba',  classId:'F3', className:'Form 3 North', termFee:170000, year:2024 },
  ],
  results: [
    // STU001
    {id:'r1',  studentId:'STU001', classId:'F1', subject:'Mathematics',  marks:72, total:100, percent:72, grade:'A', term:'Term 1', year:2024, published:true},
    {id:'r2',  studentId:'STU001', classId:'F1', subject:'English',       marks:65, total:100, percent:65, grade:'B', term:'Term 1', year:2024, published:true},
    {id:'r3',  studentId:'STU001', classId:'F1', subject:'Science',       marks:80, total:100, percent:80, grade:'A', term:'Term 1', year:2024, published:true},
    {id:'r4',  studentId:'STU001', classId:'F1', subject:'History',       marks:55, total:100, percent:55, grade:'C', term:'Term 1', year:2024, published:true},
    // STU002
    {id:'r5',  studentId:'STU002', classId:'F1', subject:'Mathematics',  marks:58, total:100, percent:58, grade:'C', term:'Term 1', year:2024, published:true},
    {id:'r6',  studentId:'STU002', classId:'F1', subject:'English',       marks:70, total:100, percent:70, grade:'A', term:'Term 1', year:2024, published:true},
    {id:'r7',  studentId:'STU002', classId:'F1', subject:'Science',       marks:45, total:100, percent:45, grade:'D', term:'Term 1', year:2024, published:true},
    // STU003
    {id:'r8',  studentId:'STU003', classId:'F2', subject:'Mathematics',  marks:88, total:100, percent:88, grade:'A', term:'Term 1', year:2024, published:true},
    {id:'r9',  studentId:'STU003', classId:'F2', subject:'English',       marks:76, total:100, percent:76, grade:'A', term:'Term 1', year:2024, published:true},
    {id:'r10', studentId:'STU003', classId:'F2', subject:'Physics',       marks:90, total:100, percent:90, grade:'A', term:'Term 1', year:2024, published:true},
  ],
  fees: [
    {id:'f1', studentId:'STU001', type:'payment', amount:100000, date:'2024-02-10', note:'First instalment'},
    {id:'f2', studentId:'STU002', type:'payment', amount:150000, date:'2024-02-08', note:'Full payment'},
    {id:'f3', studentId:'STU003', type:'payment', amount:80000,  date:'2024-02-12', note:'Part payment'},
    {id:'f4', studentId:'STU005', type:'payment', amount:170000, date:'2024-02-05', note:'Full payment'},
  ]
};

/* ── ID generator ──────────────────────────────────────────── */
function genId(prefix='ID') {
  return prefix + Date.now().toString(36).toUpperCase();
}

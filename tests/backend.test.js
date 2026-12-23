// Local executable tests for the Google Apps Script backend. No real Sheets or PINs used.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(
  path.join(__dirname, "..", "Code.gs"), "utf8");

class Range {
  constructor(sheet, row, col, nrow, ncol) {
    this.sh = sheet; this.r = row - 1; this.c = col - 1;
    this.nr = nrow; this.nc = ncol;
  }
  getValues() {
    return Array.from({length:this.nr},(_,i)=>
      Array.from({length:this.nc},(_,j)=>this.sh.cells[this.r+i]?.[this.c+j] ?? ""));
  }
  getDisplayValues() { return this.getValues().map(r=>r.map(v=>String(v))); }
  setValues(rows) {
    assert.equal(rows.length,this.nr);
    rows.forEach((row,i)=>{
      assert.equal(row.length,this.nc);
      while(this.sh.cells.length<=this.r+i)this.sh.cells.push([]);
      row.forEach((v,j)=>this.sh.cells[this.r+i][this.c+j]=v);
    }); return this;
  }
  setValue(value) { return this.setValues([[value]]); }
}
class Sheet {
  constructor(name) { this.name=name; this.cells=[]; }
  getName() { return this.name; }
  getLastRow() {
    for(let i=this.cells.length-1;i>=0;i--)
      if(this.cells[i].some(v=>v!=="" && v!==undefined && v!==null))return i+1;
    return 0;
  }
  getRange(r,c,nr=1,nc=1) { return new Range(this,r,c,nr,nc); }
  getDataRange() {
    const n=Math.max(this.getLastRow(),1);
    const cols=Math.max(1,...this.cells.map(r=>r.length));
    return this.getRange(1,1,n,cols);
  }
  appendRow(row) { this.cells.push([...row]); }
  setFrozenRows() {}
}
class Book {
  constructor(){this.sheets=new Map();}
  getSheetByName(name){return this.sheets.get(name)||null;}
  insertSheet(name){const sh=new Sheet(name);this.sheets.set(name,sh);return sh;}
}
const book=new Book(),cache=new Map(),properties=new Map();
const ctx={
  SpreadsheetApp:{getActiveSpreadsheet:()=>book},
  CacheService:{getScriptCache:()=>({
    get:k=>cache.get(k)||null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)
  })},
  PropertiesService:{getScriptProperties:()=>({
    getProperty:k=>properties.get(k)||null,
    setProperty:(k,v)=>properties.set(k,String(v)),
    deleteProperty:k=>properties.delete(k)
  })},
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  Utilities:{
    getUuid:()=>crypto.randomUUID(),
    DigestAlgorithm:{SHA_256:"sha256"},Charset:{UTF_8:"utf8"},
    computeDigest:(_algo,value)=>Array.from(crypto.createHash("sha256").update(value,"utf8").digest()).map(b=>b>127?b-256:b),
    formatDate:(date,_tz,fmt)=>{
      const iso=new Date(date).toISOString();
      return fmt==="yyyy-MM-dd"?iso.slice(0,10):iso.slice(0,19).replace("T"," ");
    }
  },
  ContentService:{
    MimeType:{JSON:"JSON"},
    createTextOutput:body=>({body,setMimeType(){return this}})
  },
  Logger:{log:()=>{}},Session:{getScriptTimeZone:()=>"Asia/Ho_Chi_Minh"},
  Date,JSON,Set,Number,String,Array,Object,Math,Error
};
vm.createContext(ctx);
vm.runInContext(source,ctx);
const row=(sheet,r)=>book.getSheetByName(sheet).cells[r-1];
function get(){
  const ret=ctx.doGet();
  return JSON.parse(ret.body);
}
function post(action,body){
  const res=ctx.doPost({postData:{contents:JSON.stringify({action,...body})}});
  return JSON.parse(res.body);
}
function success(res,desc){
  assert.equal(res.ok,true,desc+" : "+(res.error||""));
}
function fail(res,needle){
  assert.equal(res.ok,false,"expected failure");
  assert.match(res.error,new RegExp(needle,"i"));
}
// Seed legacy 2027 Sheet (old six-column leave, legacy browser token).
const oldStaff=book.insertSheet("NhanSu");
oldStaff.cells=[["name"],["Nguyễn Thị An"],["Trần Văn Bình"],["Lê Thị Quản lý"]];
const oldLeaves=book.insertSheet("DangKy");
oldLeaves.cells=[["id","date","name","note","createdAt","token"],
  ["legacy-1","2027-01-10","Nguyễn Thị An","Phép năm","2026-12-23 08:00",""]];
assert.match(ctx.setup(),/nâng cấp/);
assert.equal(row("DangKy",2)[7],"APPROVED");
assert.equal(row("DangKy",2)[6],row("NhanSu",2)[1],"legacy owner migrated");
assert.equal(book.getSheetByName("LichSu").getLastRow(),1);
assert.equal(ctx.setup().includes("Đã nâng cấp"),true,"setup repeat safe");
assert.equal(book.getSheetByName("DangKy").getLastRow(),2);
row("NhanSu",4)[2]="MANAGER";
const pins=ctx.provisionMissingPins();
assert.equal(pins.length,3);
assert.equal(pins.every(x=>/^\d{10}$/.test(x.pin)),true);
const A=pins.find(x=>x.name.includes("An"));
const B=pins.find(x=>x.name.includes("Bình"));
const M=pins.find(x=>x.name.includes("Quản lý"));
assert.equal(ctx.provisionMissingPins().length,0,"no repeat PIN provisioning");
const publicData=get().data;
assert.equal(publicData.staff.length,3);
assert.equal(publicData.leaves[0].status,"APPROVED");
assert.equal(publicData.leaves[0].staffId,A.staffId);
assert.equal(JSON.stringify(publicData).includes(A.pin),false);
assert.equal(JSON.stringify(publicData).includes("pinHash"),false);
assert.equal(JSON.stringify(publicData).includes("pinSalt"),false);
fail(post("remove",{id:"legacy-1",token:""}),"PIN");
fail(post("add",{staffId:A.staffId,pin:"1234567890",dates:["2027-01-11"]}),"PIN");
success(post("add",{staffId:B.staffId,pin:B.pin,dates:["2027-01-10"],note:"Phép năm"}),"B pending");
let bob=get().data.leaves.find(l=>l.staffId===B.staffId);
assert.equal(bob.status,"PENDING");
fail(post("add",{staffId:M.staffId,pin:M.pin,dates:["2027-01-10"]}),"đủ 2");
fail(post("remove",{staffId:M.staffId,pin:M.pin,id:bob.id}),"chủ đăng ký");
fail(post("edit",{staffId:A.staffId,pin:A.pin,id:bob.id,date:"2027-01-12",note:"Bad"}),"chủ đăng ký");
fail(post("decide",{staffId:A.staffId,pin:A.pin,id:bob.id,decision:"APPROVED"}),"trưởng khoa");
success(post("decide",{staffId:M.staffId,pin:M.pin,id:bob.id,decision:"REJECTED",decisionNote:"Khoa thiếu người"}),"reject");
bob=get().data.leaves.find(l=>l.id===bob.id);
assert.equal(bob.status,"REJECTED");
assert.equal(bob.decisionNote,"Khoa thiếu người");
success(post("add",{staffId:M.staffId,pin:M.pin,dates:["2027-01-10"]}),"manager self-register");
let managerLeave=get().data.leaves.find(l=>l.staffId===M.staffId);
assert.equal(managerLeave.status,"APPROVED");
fail(post("decide",{staffId:M.staffId,pin:M.pin,id:managerLeave.id,decision:"REJECTED"}),"trưởng khoa");
success(post("edit",{staffId:B.staffId,pin:B.pin,id:bob.id,date:"2027-01-12",note:"Việc riêng"}),"resubmit");
bob=get().data.leaves.find(l=>l.id===bob.id);
assert.equal(bob.status,"PENDING");
success(post("decide",{staffId:M.staffId,pin:M.pin,id:bob.id,decision:"APPROVED"}),"approve");
success(post("edit",{staffId:B.staffId,pin:B.pin,id:bob.id,date:"2027-01-13",note:"Sửa"}),"edit resets pending");
assert.equal(get().data.leaves.find(l=>l.id===bob.id).status,"PENDING");
success(post("remove",{staffId:B.staffId,pin:B.pin,id:bob.id}),"cancel");
assert.equal(get().data.leaves.find(l=>l.id===bob.id).status,"CANCELLED");
fail(post("edit",{staffId:B.staffId,pin:B.pin,id:bob.id,date:"2027-01-14"}),"đã hủy");
fail(post("add",{staffId:A.staffId,pin:A.pin,dates:["2027-02-30"]}),"không hợp lệ");
fail(post("add",{staffId:A.staffId,pin:A.pin,dates:["2028-01-01"]}),"không hợp lệ");
const newPin=ctx.resetStaffPin(A.staffId);
assert.match(newPin.pin,/^\d{10}$/);
fail(post("edit",{staffId:A.staffId,pin:A.pin,id:"legacy-1",date:"2027-01-11"}),"PIN");
success(post("edit",{staffId:A.staffId,pin:newPin.pin,id:"legacy-1",date:"2027-01-11",note:"Phép năm"}),"old migrated entry editable by owner");
assert.equal(get().data.leaves.find(l=>l.id==="legacy-1").status,"PENDING");
assert.ok(book.getSheetByName("LichSu").getLastRow()>5,"audit recorded");
assert.equal(get().ok,true);
console.log("PASS: setup/migration, identities, PIN, ownership, approvals, reset, audit, capacity, status");

// Fresh Sheet: self-registration, name+PIN login, one-time manager invite, verification gate.
book.sheets.clear();cache.clear();properties.clear();
assert.match(ctx.setup(),/tự tạo tài khoản/);
const invite=ctx.createManagerActivationCode();
assert.match(invite,/^[A-F0-9]{64}$/);
const newEmp=post("register",{name:"Nguyễn Thị Lan",pin:"1234567890"});
success(newEmp,"employee self-register");
assert.equal(newEmp.data.staff[0].role,"EMPLOYEE");
assert.equal(newEmp.data.staff[0].verified,false);
assert.equal(newEmp.data.staff[0].ready,true);
const login=post("login",{name:"Nguyễn Thị Lan",pin:"1234567890"});
success(login,"login by name and PIN");
assert.equal(login.staffId,newEmp.staffId);
fail(post("login",{name:"Nguyễn Thị Lan",pin:"0000000000"}),"Tên hoặc PIN");
const duplicate=post("register",{name:"Nguyễn Thị Lan",pin:"1234567891"});
success(duplicate,"same display name can create a separate identity");
assert.notEqual(duplicate.staffId,newEmp.staffId);
assert.equal(post("login",{name:"Nguyễn Thị Lan",pin:"1234567891"}).staffId,duplicate.staffId);
success(post("add",{staffId:duplicate.staffId,pin:"1234567891",dates:["2027-02-01"]}),"unverified duplicate identity does not reserve daily capacity");
assert.equal(get().data.leaves.find(x=>x.staffId===duplicate.staffId).status,"UNVERIFIED");
fail(post("activateManager",{name:"Trưởng khoa",pin:"1234567892",activationCode:"WRONG"}),"Mã kích hoạt");
const newManager=post("activateManager",{name:"Trưởng khoa",pin:"1234567892",activationCode:invite});
success(newManager,"one-time manager activation");
assert.equal(newManager.data.staff.find(x=>x.id===newManager.staffId).role,"MANAGER");
assert.equal(newManager.data.staff.find(x=>x.id===newManager.staffId).verified,true);
fail(post("activateManager",{name:"Người khác",pin:"1234567893",activationCode:invite}),"Mã kích hoạt");
const managerOwnLeave=post("add",{staffId:newManager.staffId,pin:"1234567892",dates:["2027-02-01"]});
success(managerOwnLeave,"manager self-registers and auto-approves");
const pendingLeave=post("add",{staffId:newEmp.staffId,pin:"1234567890",dates:["2027-02-01"]});
success(pendingLeave,"unverified employee may submit a request awaiting identity confirmation");
const firstRequest=get().data.leaves.find(x=>x.staffId===newEmp.staffId);
assert.equal(firstRequest.status,"UNVERIFIED");
fail(post("add",{staffId:newEmp.staffId,pin:"1234567890",dates:["2027-02-01"]}),"đã đăng ký");
fail(post("decide",{staffId:newManager.staffId,pin:"1234567892",id:firstRequest.id,decision:"APPROVED"}),"xác nhận danh tính");
fail(post("verify",{staffId:newEmp.staffId,pin:"1234567890",targetStaffId:newEmp.staffId}),"trưởng khoa");
success(post("verify",{staffId:newManager.staffId,pin:"1234567892",targetStaffId:newEmp.staffId}),"manager verifies employee identity");
assert.equal(get().data.leaves.find(x=>x.id===firstRequest.id).status,"PENDING");
assert.equal(get().data.leaves.filter(x=>x.date==="2027-02-01"&&["PENDING","APPROVED"].includes(x.status)).length,2);
fail(post("verify",{staffId:newManager.staffId,pin:"1234567892",targetStaffId:duplicate.staffId}),"tài khoản khác cùng họ tên");
fail(post("register",{name:"Nguyễn Thị Lan",pin:"1234567894"}),"đã có tài khoản được xác minh");
success(post("decide",{staffId:newManager.staffId,pin:"1234567892",id:firstRequest.id,decision:"APPROVED"}),"verified employee leave can be approved");
assert.equal(get().data.staff.find(x=>x.id===newEmp.staffId).verified,true);
assert.equal(get().data.staff.find(x=>x.id===duplicate.staffId).verified,false);
console.log("PASS: self-registration, name+PIN login, duplicate names, one-time manager activation, verification gate");

import os,re,json,sqlite3,secrets,hashlib,hmac,io,random
from datetime import datetime,timezone,timedelta
from functools import wraps
from flask import Flask,request,jsonify,session,send_from_directory,abort
try:
 from dotenv import load_dotenv
 load_dotenv(os.path.join(os.path.dirname(__file__),'.env'))
except ImportError: pass
BASE=os.path.dirname(os.path.abspath(__file__)); DB_PATH=os.path.join(BASE,'aptitude_test_pro.db')
app=Flask(__name__,static_folder=None);app.secret_key=os.environ.get('SECRET_KEY') or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SAMESITE='Lax',SESSION_COOKIE_SECURE=os.environ.get('COOKIE_SECURE','0')=='1',SESSION_COOKIE_NAME='aptitude_test_pro_session',PERMANENT_SESSION_LIFETIME=timedelta(days=365),SESSION_REFRESH_EACH_REQUEST=True,MAX_CONTENT_LENGTH=20*1024*1024)
def db():
 c=sqlite3.connect(DB_PATH);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON');return c
def now():return datetime.now(timezone.utc).isoformat()
def pw_hash(p,s=None):
 s=s or secrets.token_hex(16);return s+'$'+hashlib.pbkdf2_hmac('sha256',p.encode(),s.encode(),240000).hex()
def pw_ok(p,v):
 try:s,h=v.split('$',1);return hmac.compare_digest(hashlib.pbkdf2_hmac('sha256',p.encode(),s.encode(),240000).hex(),h)
 except: return False
def clean_email(v):return str(v or '').strip().lower()
def init_db():
 c=db();c.executescript('''
 CREATE TABLE IF NOT EXISTS admins(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,created_at TEXT);
 CREATE TABLE IF NOT EXISTS questions(id INTEGER PRIMARY KEY,question TEXT NOT NULL,category TEXT,topic TEXT,difficulty TEXT,options_json TEXT,answer TEXT,explanation TEXT,marks INTEGER DEFAULT 1,fingerprint TEXT UNIQUE,created_at TEXT);
 CREATE TABLE IF NOT EXISTS tests(id INTEGER PRIMARY KEY,title TEXT NOT NULL,description TEXT,category TEXT,duration_minutes INTEGER,question_count INTEGER,is_active INTEGER DEFAULT 1,created_at TEXT);
 CREATE TABLE IF NOT EXISTS test_questions(test_id INTEGER REFERENCES tests(id) ON DELETE CASCADE,question_id INTEGER REFERENCES questions(id) ON DELETE CASCADE,position INTEGER,PRIMARY KEY(test_id,question_id));
 CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,student_id INTEGER REFERENCES students(id),test_id INTEGER REFERENCES tests(id),started_at TEXT,submitted_at TEXT,answers_json TEXT DEFAULT '{}',reviews_json TEXT DEFAULT '{}',correct INTEGER DEFAULT 0,total INTEGER DEFAULT 0,answered INTEGER DEFAULT 0,score REAL DEFAULT 0,time_taken INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS attempt_questions(attempt_id TEXT REFERENCES attempts(id) ON DELETE CASCADE,question_id INTEGER REFERENCES questions(id),position INTEGER,PRIMARY KEY(attempt_id,question_id));
 ''')
 cols=[r['name'] for r in c.execute('PRAGMA table_info(students)')]
 if 'password_hash' not in cols:c.execute('ALTER TABLE students ADD COLUMN password_hash TEXT')
 admin=clean_email(os.getenv('ADMIN_EMAIL','admin@aptitudetestpro.com'))
 if not c.execute('SELECT 1 FROM admins WHERE email=?',(admin,)).fetchone():c.execute('INSERT INTO admins(email,password_hash) VALUES(?,?)',(admin,pw_hash(os.getenv('ADMIN_PASSWORD','Admin@123'))))
 demo=c.execute("SELECT id FROM students WHERE email='student@aptitudetestpro.com' AND name='Demo Student'").fetchone()
 if demo and not c.execute('SELECT 1 FROM attempts WHERE student_id=? LIMIT 1',(demo['id'],)).fetchone():c.execute('DELETE FROM students WHERE id=?',(demo['id'],))
 # Do not insert demo questions or a default test into a new database.
 # Clean up only the exact built-in demo records from earlier versions, and
 # only when they are not referenced by any test or submitted attempt.
 demo_questions=[
  'What is 25% of 400?',
  'A price increases by 20% and then decreases by 10%. What is the net change?',
  'Find the next number: 2, 6, 12, 20, 30, ?',
  'If CAT is coded as DBU, how is DOG coded?',
  'Choose the synonym of rapid.',
  'What is 15% of 240?',
  'Simplify the ratio 12:18.',
  'Which SQL command retrieves records?',
  'Which keyword defines a function in Python?',
  'A shopkeeper buys an item for 500 and sells it for 600. Profit percent?']
 starter=c.execute("SELECT id FROM tests WHERE title='Aptitude Starter Test'").fetchall()
 for test in starter:
  used=c.execute('SELECT 1 FROM attempts WHERE test_id=? LIMIT 1',(test['id'],)).fetchone()
  if not used:c.execute('DELETE FROM tests WHERE id=?',(test['id'],))
 for question in demo_questions:
  row=c.execute('SELECT id FROM questions WHERE question=?',(question,)).fetchone()
  if row:
   qid=row['id']
   referenced=c.execute('SELECT 1 FROM test_questions WHERE question_id=? UNION ALL SELECT 1 FROM attempt_questions WHERE question_id=? LIMIT 1',(qid,qid)).fetchone()
   if not referenced:c.execute('DELETE FROM questions WHERE id=?',(qid,))
 c.commit();c.close()
def admin_req(fn):
 @wraps(fn)
 def w(*a,**k):
  if not session.get('admin_id'):return jsonify(error='Admin login required.'),401
  return fn(*a,**k)
 return w
def student_req(fn):
 @wraps(fn)
 def w(*a,**k):
  if not session.get('student_id'):return jsonify(error='Please login to continue.'),401
  return fn(*a,**k)
 return w
def normalize(q):
 if not isinstance(q,dict):raise ValueError('Question must be an object.')
 text=str(q.get('question') or q.get('text') or q.get('question_text') or '').strip();raw=q.get('options') or q.get('choices') or {}
 if isinstance(raw,list):raw={k:raw[i] for i,k in enumerate('ABCD') if i<len(raw)}
 opts={}
 if isinstance(raw,dict):
  for k,v in raw.items():
   key=str(k).strip().upper()
   if key in 'ABCDEFGH' and str(v).strip():opts[key]=str(v).strip()
 elif isinstance(raw,list):
  opts={chr(65+i):str(v).strip() for i,v in enumerate(raw[:8]) if str(v).strip()}
 av=q.get('answer') or q.get('correct_answer') or q.get('correctOption') or q.get('correct_option') or '';ans=str(av).strip().upper()
 if ans not in opts:
  for k,v in opts.items():
   if v and str(av).strip().lower()==v.lower():ans=k
 if not text or len(opts)<2 or ans not in opts:raise ValueError('Each question needs text, at least two non-empty options (A-H), and a correct answer matching an option key.')
 category=str(q.get('category') or 'General Aptitude').strip()
 difficulty=str(q.get('difficulty') or 'Medium').strip().title()
 if not category:raise ValueError('Question category is required.')
 if difficulty not in ('Easy','Medium','Hard'):raise ValueError('Difficulty must be Easy, Medium or Hard.')
 return {'question':text,'category':category,'topic':str(q.get('topic') or '').strip(),'difficulty':difficulty,'options':opts,'answer':ans,'explanation':str(q.get('explanation') or q.get('solution') or ''),'marks':max(1,int(q.get('marks') or 1))}
def insert_question(c,q):
 q=normalize(q);fp=hashlib.sha256(re.sub(r'\W+','',q['question'].lower()).encode()).hexdigest()
 cur=c.execute('INSERT OR IGNORE INTO questions(question,category,topic,difficulty,options_json,answer,explanation,marks,fingerprint,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',(q['question'],q['category'],q['topic'],q['difficulty'],json.dumps(q['options']),q['answer'],q['explanation'],q['marks'],fp,now()));return cur.rowcount==1
@app.get('/api/health')
def health():return jsonify(status='ok',service='Aptitude Test Pro')
@app.get('/api/config')
def public_config():return jsonify(google_client_id=os.getenv('GOOGLE_CLIENT_ID','').strip())
@app.get('/')
def home():return send_from_directory(BASE,'landing.html')
@app.get('/<path:path>')
def static(path):
 if path.startswith('api/'):abort(404)
 return send_from_directory(BASE,path)
@app.post('/api/student/register')
def register():
 d=request.get_json(silent=True) or {};name=str(d.get('name','')).strip();email=clean_email(d.get('email'));password=str(d.get('password',''))
 if len(name)<2 or '@' not in email or len(password)<8:return jsonify(error='Enter a valid name/email and password of at least 8 characters.'),400
 c=db()
 try:c.execute('INSERT INTO students(name,email,password_hash,created_at) VALUES(?,?,?,?)',(name,email,pw_hash(password),now()));c.commit();sid=c.execute('SELECT id FROM students WHERE email=?',(email,)).fetchone()['id']
 except sqlite3.IntegrityError:c.close();return jsonify(error='Email already registered. Please login.'),409
 c.close();session.clear();session.permanent=True;session['student_id']=sid;return jsonify(ok=True,name=name,email=email),201
@app.post('/api/student/login')
def student_login():
 d=request.get_json(silent=True) or {};email=clean_email(d.get('email'));c=db();r=c.execute('SELECT * FROM students WHERE email=?',(email,)).fetchone();c.close()
 if not r or not r['password_hash'] or not pw_ok(str(d.get('password','')),r['password_hash']):return jsonify(error='Invalid student email or password.'),401
 session.clear();session.permanent=True;session['student_id']=r['id'];return jsonify(ok=True,name=r['name'],email=r['email'])
@app.post('/api/student/google-login')
def student_google_login():
 d=request.get_json(silent=True) or {};credential=str(d.get('credential') or '').strip();client_id=os.getenv('GOOGLE_CLIENT_ID','').strip()
 if not client_id:return jsonify(error='Google Sign-In is not configured. Add GOOGLE_CLIENT_ID to the .env file and restart the server.'),503
 if not credential:return jsonify(error='Google credential is missing.'),400
 try:
  from google.oauth2 import id_token
  from google.auth.transport import requests as google_requests
  info=id_token.verify_oauth2_token(credential,google_requests.Request(),client_id)
  email=clean_email(info.get('email'));name=str(info.get('name') or info.get('given_name') or 'Student').strip()
  if not email or info.get('email_verified') is not True:raise ValueError('Google email is not verified.')
 except ImportError:return jsonify(error='Google authentication dependency is missing. Run run_windows.bat to install requirements.'),503
 except Exception:return jsonify(error='Google sign-in could not be verified. Please try again.'),401
 c=db();r=c.execute('SELECT id,name,email FROM students WHERE email=?',(email,)).fetchone()
 if r:sid=r['id'];display_name=r['name']
 else:
  try:
   cur=c.execute('INSERT INTO students(name,email,password_hash,created_at) VALUES(?,?,?,?)',(name,email,pw_hash(secrets.token_urlsafe(32)),now()));sid=cur.lastrowid;display_name=name
  except sqlite3.IntegrityError:
   r=c.execute('SELECT id,name FROM students WHERE email=?',(email,)).fetchone();sid=r['id'];display_name=r['name']
 c.commit();c.close();session.clear();session.permanent=True;session['student_id']=sid
 return jsonify(ok=True,name=display_name,email=email,provider='google')

@app.get('/api/student/me')
@student_req
def me():
 c=db();r=c.execute('SELECT name,email,created_at FROM students WHERE id=?',(session['student_id'],)).fetchone();c.close();return jsonify(dict(r))
@app.post('/api/student/logout')
def student_logout():session.clear();return jsonify(ok=True)
@app.post('/api/admin/login')
def admin_login():
 d=request.get_json(silent=True) or {};c=db();r=c.execute('SELECT * FROM admins WHERE email=?',(clean_email(d.get('email')),)).fetchone();c.close()
 if not r or not pw_ok(str(d.get('password','')),r['password_hash']):return jsonify(error='Invalid admin email or password.'),401
 session.clear();session.permanent=True;session['admin_id']=r['id'];return jsonify(ok=True)
@app.post('/api/admin/logout')
def admin_logout():session.clear();return jsonify(ok=True)
@app.get('/api/admin/me')
@admin_req
def admin_me():return jsonify(ok=True)
@app.post('/api/admin/password')
@admin_req
def admin_password():
 d=request.get_json(silent=True) or {};old=str(d.get('current_password',''));new=str(d.get('new_password',''))
 if len(new)<10:return jsonify(error='New password must contain at least 10 characters.'),400
 c=db();r=c.execute('SELECT password_hash FROM admins WHERE id=?',(session['admin_id'],)).fetchone()
 if not r or not pw_ok(old,r['password_hash']):c.close();return jsonify(error='Current password is incorrect.'),401
 c.execute('UPDATE admins SET password_hash=? WHERE id=?',(pw_hash(new),session['admin_id']));c.commit();c.close();return jsonify(ok=True)
@app.get('/api/admin/summary')
@admin_req
def admin_summary():
 c=db();out={k:c.execute(sql).fetchone()[0] for k,sql in {'questions':'SELECT COUNT(*) FROM questions','tests':'SELECT COUNT(*) FROM tests','students':'SELECT COUNT(*) FROM students','attempts':'SELECT COUNT(*) FROM attempts WHERE submitted_at IS NOT NULL'}.items()};c.close();return jsonify(out)
@app.get('/api/admin/question-bank/summary')
@admin_req
def admin_question_bank_summary():
 c=db()
 total=int(c.execute('SELECT COUNT(*) FROM questions').fetchone()[0] or 0)
 rows=c.execute("SELECT COALESCE(NULLIF(TRIM(category),''),'Uncategorized') AS category,COUNT(*) AS count FROM questions GROUP BY COALESCE(NULLIF(TRIM(category),''),'Uncategorized') ORDER BY count DESC,category COLLATE NOCASE").fetchall()
 levels=c.execute("SELECT COALESCE(NULLIF(TRIM(difficulty),''),'Unspecified') AS level,COUNT(*) AS count FROM questions GROUP BY COALESCE(NULLIF(TRIM(difficulty),''),'Unspecified') ORDER BY CASE lower(level) WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 WHEN 'hard' THEN 3 ELSE 4 END,level COLLATE NOCASE").fetchall()
 c.close()
 return jsonify(total=total,categories=[dict(category=r['category'],count=int(r['count'])) for r in rows],levels=[dict(level=r['level'],count=int(r['count'])) for r in levels])

@app.get('/api/admin/attempts/last-seven-days')
@admin_req
def admin_attempts_last_seven_days():
 # Store timestamps in UTC, but group completed attempts by India calendar day.
 # This prevents late-evening IST submissions from appearing on the previous UTC day.
 from datetime import date,timedelta
 try:
  from zoneinfo import ZoneInfo
  ist=ZoneInfo('Asia/Kolkata')
 except Exception:
  ist=timezone(timedelta(hours=5,minutes=30))
 today=datetime.now(ist).date()
 days=[today-timedelta(days=i) for i in range(6,-1,-1)]
 start=datetime.combine(days[0],datetime.min.time(),tzinfo=ist).astimezone(timezone.utc)
 end=datetime.combine(days[-1]+timedelta(days=1),datetime.min.time(),tzinfo=ist).astimezone(timezone.utc)
 c=db()
 rows=c.execute('SELECT submitted_at FROM attempts WHERE submitted_at IS NOT NULL AND submitted_at>=? AND submitted_at<?',(start.isoformat(),end.isoformat())).fetchall()
 c.close()
 counts={d.isoformat():0 for d in days}
 for row in rows:
  try:
   stamp=datetime.fromisoformat(row['submitted_at'])
   if stamp.tzinfo is None:stamp=stamp.replace(tzinfo=timezone.utc)
   local_day=stamp.astimezone(ist).date().isoformat()
   if local_day in counts:counts[local_day]+=1
  except (TypeError,ValueError):
   continue
 return jsonify(labels=[d.strftime('%a') for d in days],dates=[d.isoformat() for d in days],counts=[counts[d.isoformat()] for d in days],timezone='Asia/Kolkata',today=today.isoformat())

@app.route('/api/admin/questions',methods=['GET','POST'])
@admin_req
def admin_questions():
 c=db()
 if request.method=='POST':
  try:
   payload=request.get_json(silent=True) or {}
   normalized=normalize(payload)
   fingerprint=hashlib.sha256(re.sub(r'\W+','',normalized['question'].lower()).encode()).hexdigest()
   ok=insert_question(c,normalized);c.commit()
   if not ok:
    c.close();return jsonify(error='Duplicate question.'),409
   row=c.execute('SELECT id FROM questions WHERE fingerprint=?',(fingerprint,)).fetchone()
   qid=int(row['id']);c.close();return jsonify(ok=True,id=qid),201
  except Exception as e:
   c.close();return jsonify(error=str(e)),400
 rows=c.execute('SELECT * FROM questions ORDER BY id DESC').fetchall();c.close();return jsonify(questions=[dict(id=r['id'],question=r['question'],category=r['category'],topic=r['topic'],difficulty=r['difficulty'],marks=r['marks'],options=json.loads(r['options_json']),answer=r['answer'],explanation=r['explanation']) for r in rows])
@app.route('/api/admin/questions/<int:qid>',methods=['PUT','DELETE'])
@admin_req
def admin_question(qid):
 c=db()
 if request.method=='DELETE':
  used=c.execute('SELECT 1 FROM attempt_questions WHERE question_id=? LIMIT 1',(qid,)).fetchone()
  if used:c.close();return jsonify(error='This question is already used in a test attempt and cannot be deleted.'),409
  c.execute('DELETE FROM test_questions WHERE question_id=?',(qid,));c.execute('DELETE FROM questions WHERE id=?',(qid,));c.commit();c.close();return jsonify(ok=True)
 try:q=normalize(request.get_json(silent=True) or {});fp=hashlib.sha256(re.sub(r'\W+','',q['question'].lower()).encode()).hexdigest();c.execute('UPDATE questions SET question=?,category=?,topic=?,difficulty=?,options_json=?,answer=?,explanation=?,marks=?,fingerprint=? WHERE id=?',(q['question'],q['category'],q['topic'],q['difficulty'],json.dumps(q['options']),q['answer'],q['explanation'],q['marks'],fp,qid));c.commit()
 except Exception as e:c.close();return jsonify(error=str(e)),400
 c.close();return jsonify(ok=True)
@app.post('/api/admin/import-json')
@admin_req
def import_json():
 d=request.get_json(silent=True);items=d if isinstance(d,list) else d.get('questions') if isinstance(d,dict) else None
 if items is None and isinstance(d,dict) and isinstance(d.get('data'),dict):items=d['data'].get('questions')
 if not isinstance(items,list):return jsonify(error='JSON must contain a questions array.'),400
 c=db();added=dupes=0;errors=[]
 for i,item in enumerate(items):
  try:
   was_added=insert_question(c,item)
   if was_added:added+=1
   else:dupes+=1
  except Exception as e:errors.append({'index':i+1,'error':str(e)})
 c.commit();c.close();return jsonify(imported=added,duplicates=dupes,total=len(items),errors=errors)
@app.post('/api/admin/import-pdf')
@admin_req
def import_pdf():
 f=request.files.get('file')
 if not f or not f.filename.lower().endswith('.pdf'):return jsonify(error='Upload a PDF file.'),400
 try:
  from pypdf import PdfReader;txt='\n'.join(p.extract_text() or '' for p in PdfReader(io.BytesIO(f.read())).pages)
 except ImportError:return jsonify(error='Install pypdf from requirements.txt.'),500
 except Exception as e:return jsonify(error='Cannot read PDF: '+str(e)),400
 blocks=re.split(r'(?m)(?=^\s*(?:Q(?:uestion)?\s*)?\d+[.)]\s+)',txt);items=[]
 for b in blocks:
  qm=re.search(r'(?s)^\s*(?:Q(?:uestion)?\s*)?\d+[.)]\s*(.*?)(?=\s+A[.)]\s*)',b)
  opts={}
  for k in 'ABCD':
   m=re.search(r'(?s)(?:^|\s)'+k+r'[.)]\s*(.*?)(?=\s+[ABCD][.)]\s*|$)',b)
   if m:opts[k]=m.group(1).strip()
  am=re.search(r'(?i)(?:answer|ans|correct\s*option)\s*[:.-]?\s*\(?([ABCD])\)?',b)
  if qm and len(opts)==4 and am:items.append({'question':qm.group(1).strip(),'options':opts,'answer':am.group(1).upper(),'category':'Imported PDF','explanation':'Imported from PDF. Verify the answer before publishing.'})
 if not items:return jsonify(error='No complete A-D questions with an answer key found. Scanned PDFs need OCR; add missing answers using Gemini JSON.'),422
 c=db();a=du=0
 for q in items:
  if insert_question(c,q):a+=1
  else:du+=1
 c.commit();c.close();return jsonify(detected=len(items),imported=a,duplicates=du)
@app.route('/api/admin/tests',methods=['GET','POST'])
@admin_req
def admin_tests():
 c=db()
 if request.method=='GET':
  rows=c.execute('SELECT t.*,COUNT(tq.question_id) assigned FROM tests t LEFT JOIN test_questions tq ON tq.test_id=t.id GROUP BY t.id ORDER BY t.id DESC').fetchall();c.close();return jsonify(tests=[dict(r) for r in rows])
 d=request.get_json(silent=True) or {};title=str(d.get('title','')).strip()
 if not title:c.close();return jsonify(error='Test title required.'),400
 try:count=max(1,min(100,int(d.get('question_count',25))));duration=max(1,min(300,int(d.get('duration_minutes',30))))
 except: c.close();return jsonify(error='Question count and duration must be numbers.'),400
 cur=c.execute('INSERT INTO tests(title,description,category,duration_minutes,question_count,created_at) VALUES(?,?,?,?,?,?)',(title,str(d.get('description','')),str(d.get('category','General Aptitude')),duration,count,now()));tid=cur.lastrowid
 ids=d.get('question_ids') or []
 try:
  ids=list(dict.fromkeys(int(qid) for qid in ids))
  if ids:
   found=c.execute('SELECT COUNT(*) FROM questions WHERE id IN ('+','.join('?' for _ in ids)+')',ids).fetchone()[0]
   if found!=len(ids):raise ValueError('One or more selected question IDs do not exist.')
  else:
   # When the admin chooses automatic selection, select questions from the
   # requested category rather than publishing an empty test.
   available=c.execute("SELECT id FROM questions WHERE lower(trim(COALESCE(category,''))) = lower(trim(?)) ORDER BY id DESC LIMIT ?",(str(d.get('category','General Aptitude')).strip(),count)).fetchall()
   ids=[int(r['id']) for r in available]
   if not ids:raise ValueError('No questions found in this category. Add or select questions before publishing the test.')
  for i,qid in enumerate(ids):c.execute('INSERT INTO test_questions(test_id,question_id,position) VALUES(?,?,?)',(tid,qid,i))
  c.execute('UPDATE tests SET question_count=? WHERE id=?',(len(ids),tid))
 except Exception as e:
  c.execute('DELETE FROM tests WHERE id=?',(tid,));c.commit();c.close();return jsonify(error=str(e)),400
 c.commit();c.close();return jsonify(ok=True,id=tid),201
@app.post('/api/admin/company-tests')
@admin_req
def create_company_test():
 d=request.get_json(silent=True) or {};test_type=str(d.get('test_type','company')).lower().strip();company=str(d.get('company_name','')).strip();title=str(d.get('title','')).strip();items=d.get('questions')
 if test_type not in ('company','mock','aptitude'):return jsonify(error='Test type must be company, mock, or aptitude.'),400
 if test_type=='company' and not company:return jsonify(error='Company name is required for a Company Test.'),400
 if not title:return jsonify(error='Test title is required.'),400
 if not isinstance(items,list) or not items:return jsonify(error='Upload a JSON file containing a non-empty questions array.'),400
 try:
  duration=max(1,min(300,int(d.get('duration_minutes',60))))
  c=db();category=('Company - '+company) if test_type=='company' else ('Mock Test' if test_type=='mock' else 'General Aptitude');ids=[];added=0;duplicates=0;errors=[]
  for i,item in enumerate(items):
   try:
    item=dict(item)
    if not str(item.get('category') or '').strip():raise ValueError('category is required for every JSON question.')
    if str(item.get('difficulty') or '').strip().lower() not in ('easy','medium','hard'):raise ValueError('difficulty must be Easy, Medium, or Hard for every JSON question.')
    item['difficulty']=str(item['difficulty']).strip().title()
    q=normalize(item);fp=hashlib.sha256(re.sub(r'\W+','',q['question'].lower()).encode()).hexdigest()
    row=c.execute('SELECT id FROM questions WHERE fingerprint=?',(fp,)).fetchone()
    if row:
     qid=int(row['id']);duplicates+=1
    else:
     cur=c.execute('INSERT INTO questions(question,category,topic,difficulty,options_json,answer,explanation,marks,fingerprint,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',(q['question'],q['category'],q['topic'],q['difficulty'],json.dumps(q['options']),q['answer'],q['explanation'],q['marks'],fp,now()));qid=cur.lastrowid;added+=1
    if qid not in ids:ids.append(qid)
   except Exception as ex:errors.append({'index':i+1,'error':str(ex)})
  if not ids:
   c.rollback();c.close();return jsonify(error='No valid questions found. Each question needs text, options A-D and answer A/B/C/D.',details=errors),422
  count=len(ids);cur=c.execute('INSERT INTO tests(title,description,category,duration_minutes,question_count,created_at) VALUES(?,?,?,?,?,?)',(title,('Company-wise test for '+company) if test_type=='company' else (('Mock test' if test_type=='mock' else 'Aptitude practice test')+' uploaded by admin'),category,duration,count,now()));tid=cur.lastrowid
  for pos,qid in enumerate(ids):c.execute('INSERT INTO test_questions(test_id,question_id,position) VALUES(?,?,?)',(tid,qid,pos))
  c.commit();c.close();return jsonify(ok=True,test_id=tid,test_type=test_type,company=company,imported=added,duplicates=duplicates,question_count=count,errors=errors),201
 except Exception as ex:
  try:c.rollback();c.close()
  except Exception:pass
  app.logger.exception('Company test import failed');return jsonify(error='Could not create company test: '+str(ex)),500

@app.get('/api/admin/tests/<int:tid>/questions')
@admin_req
def admin_test_questions(tid):
 c=db(); exists=c.execute('SELECT id FROM tests WHERE id=?',(tid,)).fetchone()
 if not exists:c.close();return jsonify(error='Test not found.'),404
 rows=c.execute('SELECT question_id FROM test_questions WHERE test_id=? ORDER BY position',(tid,)).fetchall();c.close();return jsonify(question_ids=[int(r['question_id']) for r in rows])

@app.route('/api/admin/tests/<int:tid>',methods=['PUT','DELETE'])
@admin_req
def admin_test(tid):
 c=db()
 if request.method=='DELETE':
  used=c.execute('SELECT 1 FROM attempts WHERE test_id=? LIMIT 1',(tid,)).fetchone()
  if used:c.execute('UPDATE tests SET is_active=0 WHERE id=?',(tid,));message='Test archived because it has existing attempts.'
  else:c.execute('DELETE FROM tests WHERE id=?',(tid,));message='Test deleted.'
  c.commit();c.close();return jsonify(ok=True,message=message)
 d=request.get_json(silent=True) or {}
 try:
  count=max(1,min(100,int(d.get('question_count',25))));duration=max(1,min(300,int(d.get('duration_minutes',30))))
  ids=list(dict.fromkeys(int(qid) for qid in (d.get('question_ids') or [])))
  if ids and c.execute('SELECT COUNT(*) FROM questions WHERE id IN ('+','.join('?' for _ in ids)+')',ids).fetchone()[0]!=len(ids):raise ValueError('One or more selected question IDs do not exist.')
  c.execute('UPDATE tests SET title=?,description=?,category=?,duration_minutes=?,question_count=?,is_active=? WHERE id=?',(str(d.get('title','Untitled')).strip(),d.get('description',''),d.get('category','General Aptitude'),duration,count,int(bool(d.get('is_active',True))),tid))
  c.execute('DELETE FROM test_questions WHERE test_id=?',(tid,))
  for i,qid in enumerate(ids):c.execute('INSERT INTO test_questions(test_id,question_id,position) VALUES(?,?,?)',(tid,qid,i))
  c.commit();c.close();return jsonify(ok=True)
 except Exception as e:c.close();return jsonify(error=str(e)),400
@app.get('/api/admin/students')
@admin_req
def admin_students():
 c=db();rows=c.execute('SELECT s.id,s.name,s.email,s.created_at,COUNT(a.id) tests_attempted,COALESCE(ROUND(AVG(a.score),1),0) average_score FROM students s LEFT JOIN attempts a ON a.student_id=s.id AND a.submitted_at IS NOT NULL GROUP BY s.id ORDER BY s.id DESC').fetchall();c.close();return jsonify(students=[dict(r) for r in rows])
@app.get('/api/admin/results')
@admin_req
def admin_results():
 c=db();rows=c.execute('SELECT a.id,a.score,a.correct,a.total,a.time_taken,a.submitted_at,s.name,s.email,t.title test_name FROM attempts a JOIN students s ON s.id=a.student_id JOIN tests t ON t.id=a.test_id WHERE a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC').fetchall();c.close();return jsonify(results=[dict(r) for r in rows])
@app.get('/api/tests')
def tests():
 c=db();rows=c.execute('SELECT * FROM tests WHERE is_active=1 ORDER BY id').fetchall();out=[]
 for t in rows:
  assigned_count=int(c.execute('SELECT COUNT(*) FROM test_questions WHERE test_id=?',(t['id'],)).fetchone()[0]);levels=c.execute('SELECT q.difficulty,COUNT(*) count FROM test_questions tq JOIN questions q ON q.id=tq.question_id WHERE tq.test_id=? GROUP BY q.difficulty',(t['id'],)).fetchall();level_text=', '.join(f"{r['difficulty'] or 'Unspecified'}: {r['count']}" for r in levels) or 'No questions assigned';out.append(dict(id=t['id'],title=t['title'],description=t['description'],category=t['category'],duration_minutes=t['duration_minutes'],question_count=assigned_count,difficulty=level_text))
 c.close();return jsonify(tests=out)
@app.post('/api/tests/start')
@student_req
def start_test():
 d=request.get_json(silent=True) or {}
 raw_test_id=d.get('test_id')
 c=db()
 try:
  if raw_test_id not in (None,''):
   try: test_id=int(raw_test_id)
   except (TypeError,ValueError):
    c.close();return jsonify(error='Invalid test selection. Please select a test again.'),400
   t=c.execute('SELECT * FROM tests WHERE id=? AND is_active=1',(test_id,)).fetchone()
  else:
   t=c.execute('SELECT * FROM tests WHERE is_active=1 ORDER BY id LIMIT 1').fetchone()
  if not t:
   c.close();return jsonify(error='This test is unavailable. Please choose another active test.'),404

  # A published test uses only questions explicitly assigned to that test.
  assigned=c.execute('SELECT q.id FROM questions q JOIN test_questions tq ON tq.question_id=q.id WHERE tq.test_id=? ORDER BY tq.position',(t['id'],)).fetchall()
  ids=[int(r['id']) for r in assigned]
  if not ids:
   c.close();return jsonify(error='No questions are available for this test. Please ask the admin to add questions.'),400

  aid=secrets.token_urlsafe(20)
  c.execute('INSERT INTO attempts(id,student_id,test_id,started_at,total) VALUES(?,?,?,?,?)',
            (aid,session['student_id'],t['id'],now(),len(ids)))
  for pos,qid in enumerate(ids):
   c.execute('INSERT INTO attempt_questions(attempt_id,question_id,position) VALUES(?,?,?)',(aid,qid,pos))
  c.commit()
  session['active_attempt']=aid
  c.close()
  return jsonify(attempt_id=aid,title=t['title'],duration_minutes=t['duration_minutes'],question_count=len(ids))
 except Exception:
  c.rollback()
  c.close()
  app.logger.exception('Unable to start test')
  return jsonify(error='The test could not be started due to a server/database issue. Please restart the server and try again. If it continues, send the server terminal error.'),500
@app.get('/api/attempt/<aid>')
@student_req
def get_attempt(aid):
 if session.get('active_attempt')!=aid:return jsonify(error='Invalid test session. Start a new test.'),403
 c=db();a=c.execute('SELECT a.*,t.duration_minutes,t.title FROM attempts a JOIN tests t ON t.id=a.test_id WHERE a.id=? AND a.student_id=?',(aid,session['student_id'])).fetchone()
 if not a:c.close();return jsonify(error='Attempt not found.'),404
 if a['submitted_at']:c.close();return jsonify(error='This test has already been submitted.'),409
 rs=c.execute('SELECT q.* FROM questions q JOIN attempt_questions aq ON aq.question_id=q.id WHERE aq.attempt_id=? ORDER BY aq.position',(aid,)).fetchall();elapsed=int((datetime.now(timezone.utc)-datetime.fromisoformat(a['started_at'])).total_seconds());out=[dict(id=r['id'],question=r['question'],category=r['category'] or 'Uncategorized',difficulty=r['difficulty'] or 'Unspecified',options=json.loads(r['options_json'])) for r in rs];c.close()
 return jsonify(questions=out,remaining_seconds=max(0,a['duration_minutes']*60-elapsed),title=a['title'],answers=json.loads(a['answers_json'] or '{}'),reviews=json.loads(a['reviews_json'] or '{}'))
@app.post('/api/attempt/<aid>/save')
@student_req
def save_attempt(aid):
 if session.get('active_attempt')!=aid:return jsonify(error='Invalid test attempt.'),403
 d=request.get_json(silent=True) or {};c=db();a=c.execute('SELECT submitted_at FROM attempts WHERE id=? AND student_id=?',(aid,session['student_id'])).fetchone()
 if not a:c.close();return jsonify(error='Attempt not found.'),404
 if a['submitted_at']:c.close();return jsonify(error='Test already submitted.'),409
 c.execute('UPDATE attempts SET answers_json=?,reviews_json=? WHERE id=?',(json.dumps(d.get('answers') or {}),json.dumps(d.get('reviews') or {}),aid));c.commit();c.close();return jsonify(ok=True)
@app.post('/api/tests/submit')
@student_req
def submit():
 d=request.get_json(silent=True) or {};aid=d.get('attempt_id')
 if not aid or session.get('active_attempt')!=aid:return jsonify(error='Invalid test attempt.'),403
 c=db();a=c.execute('SELECT a.*,t.duration_minutes,t.title FROM attempts a JOIN tests t ON t.id=a.test_id WHERE a.id=? AND a.student_id=?',(aid,session['student_id'])).fetchone()
 if not a:c.close();return jsonify(error='Attempt not found.'),404
 if a['submitted_at']:c.close();return jsonify(error='Already submitted.'),409
 rows=c.execute('SELECT q.id,q.question,q.category,q.difficulty,q.options_json,q.answer,q.explanation,q.marks FROM questions q JOIN attempt_questions aq ON aq.question_id=q.id WHERE aq.attempt_id=? ORDER BY aq.position',(aid,)).fetchall();answers=d.get('answers') or {};reviews=d.get('reviews') or {};correct=answered=marks=earned=0;details=[]
 for q in rows:
  chosen=answers.get(str(q['id']));is_answered=chosen in 'ABCD' if isinstance(chosen,str) else False;ok=is_answered and chosen==q['answer'];answered+=int(is_answered);correct+=int(ok);marks+=q['marks'];earned+=q['marks'] if ok else 0
  details.append(dict(id=q['id'],question=q['question'],category=q['category'] or 'Uncategorized',difficulty=q['difficulty'] or 'Unspecified',options=json.loads(q['options_json']),your_answer=chosen,correct_answer=q['answer'],is_correct=bool(ok),explanation=q['explanation'],marks=q['marks']))
 total=len(rows);score=round(earned*100/marks,2) if marks else 0;taken=min(a['duration_minutes']*60,max(0,int((datetime.now(timezone.utc)-datetime.fromisoformat(a['started_at'])).total_seconds())))
 c.execute('UPDATE attempts SET submitted_at=?,answers_json=?,reviews_json=?,correct=?,total=?,answered=?,score=?,time_taken=? WHERE id=?',(now(),json.dumps(answers),json.dumps(reviews),correct,total,answered,score,taken,aid));c.commit();c.close();session.pop('active_attempt',None)
 result=dict(attempt_id=aid,test_name=a['title'],correct=correct,incorrect=answered-correct,unattempted=total-answered,total_questions=total,score=score,time_taken=taken,marks_obtained=earned,total_marks=marks,details=details);return jsonify(result=result)
@app.get('/api/student/dashboard')
@student_req
def dashboard():
 c=db();sid=session['student_id'];rs=c.execute('SELECT score,correct,total FROM attempts WHERE student_id=? AND submitted_at IS NOT NULL',(sid,)).fetchall();scores=[r['score'] for r in rs];correct=sum(r['correct'] for r in rs);total=sum(r['total'] for r in rs);recent=c.execute('SELECT a.*,t.title test_name FROM attempts a JOIN tests t ON t.id=a.test_id WHERE a.student_id=? AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC LIMIT 6',(sid,)).fetchall();c.close();return jsonify(tests_attempted=len(rs),average_score=round(sum(scores)/len(scores),1) if scores else 0,accuracy=round(correct*100/total,1) if total else 0,best_score=max(scores) if scores else 0,recent=[dict(test_name=r['test_name'],score=r['score'],total_questions=r['total'],created_at=r['submitted_at']) for r in recent])
@app.get('/api/student/results')
@student_req
def student_results():
 c=db();rows=c.execute('SELECT a.id,a.score,a.correct,a.total,a.time_taken,a.submitted_at created_at,t.title test_name FROM attempts a JOIN tests t ON t.id=a.test_id WHERE a.student_id=? AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC',(session['student_id'],)).fetchall();c.close();return jsonify(results=[dict(r) for r in rows])
@app.get('/api/student/last-result')
@student_req
def last_result():
 c=db();r=c.execute('SELECT a.*,t.title test_name FROM attempts a JOIN tests t ON t.id=a.test_id WHERE a.student_id=? AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC LIMIT 1',(session['student_id'],)).fetchone()
 if not r:c.close();return jsonify(error='No result yet.'),404
 rows=c.execute('SELECT q.id,q.question,q.category,q.difficulty,q.options_json,q.answer,q.explanation,q.marks FROM questions q JOIN attempt_questions aq ON aq.question_id=q.id WHERE aq.attempt_id=? ORDER BY aq.position',(r['id'],)).fetchall();answers=json.loads(r['answers_json'] or '{}');details=[]
 for q in rows:
  chosen=answers.get(str(q['id']));ok=chosen==q['answer'];details.append(dict(id=q['id'],question=q['question'],category=q['category'] or 'Uncategorized',difficulty=q['difficulty'] or 'Unspecified',options=json.loads(q['options_json']),your_answer=chosen,correct_answer=q['answer'],is_correct=bool(ok),explanation=q['explanation'],marks=q['marks']))
 c.close();return jsonify(result=dict(attempt_id=r['id'],test_name=r['test_name'],score=r['score'],correct=r['correct'],incorrect=r['answered']-r['correct'],unattempted=r['total']-r['answered'],total_questions=r['total'],time_taken=r['time_taken'],details=details))
@app.get('/api/student/question-bank/summary')
@student_req
def student_question_bank_summary():
 c=db();total=int(c.execute('SELECT COUNT(*) FROM questions').fetchone()[0] or 0)
 cats=c.execute("SELECT COALESCE(NULLIF(TRIM(category),''),'Uncategorized') category,COUNT(*) count FROM questions GROUP BY COALESCE(NULLIF(TRIM(category),''),'Uncategorized') ORDER BY count DESC,category COLLATE NOCASE").fetchall()
 levels=c.execute("SELECT COALESCE(NULLIF(TRIM(difficulty),''),'Unspecified') level,COUNT(*) count FROM questions GROUP BY COALESCE(NULLIF(TRIM(difficulty),''),'Unspecified') ORDER BY CASE lower(level) WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 WHEN 'hard' THEN 3 ELSE 4 END,level COLLATE NOCASE").fetchall()
 c.close();return jsonify(total=total,categories=[dict(category=r['category'],count=int(r['count'])) for r in cats],levels=[dict(level=r['level'],count=int(r['count'])) for r in levels])

@app.get('/api/student/analytics')
@student_req
def analytics():
 c=db();sid=session['student_id']
 attempts=c.execute("""SELECT correct,total,time_taken,submitted_at FROM attempts
  WHERE student_id=? AND submitted_at IS NOT NULL ORDER BY submitted_at""",(sid,)).fetchall()
 total_questions=sum(int(r['total'] or 0) for r in attempts)
 total_correct=sum(int(r['correct'] or 0) for r in attempts)
 accuracy=round(total_correct*100/total_questions,1) if total_questions else 0
 avg_seconds=round(sum(int(r['time_taken'] or 0) for r in attempts)/len(attempts)) if attempts else 0
 from zoneinfo import ZoneInfo
 ist=ZoneInfo('Asia/Kolkata');active_dates=set()
 for r in attempts:
  try:
   stamp=datetime.fromisoformat(r['submitted_at'])
   if stamp.tzinfo is None: stamp=stamp.replace(tzinfo=timezone.utc)
   active_dates.add(stamp.astimezone(ist).date())
  except (TypeError,ValueError): pass
 today=datetime.now(ist).date();streak=0
 cursor=today if today in active_dates else today-timedelta(days=1)
 while cursor in active_dates:
  streak+=1;cursor-=timedelta(days=1)
 rows=c.execute('''SELECT COALESCE(NULLIF(TRIM(q.category),''),'Uncategorized') category,
  COALESCE(NULLIF(TRIM(q.difficulty),''),'Unspecified') level,
  COUNT(*) questions,
  SUM(CASE WHEN json_extract(a.answers_json,'$.'||q.id)=q.answer THEN 1 ELSE 0 END) correct,
  COUNT(DISTINCT a.id) attempts
  FROM attempts a JOIN attempt_questions aq ON aq.attempt_id=a.id
  JOIN questions q ON q.id=aq.question_id
  WHERE a.student_id=? AND a.submitted_at IS NOT NULL
  GROUP BY category,level ORDER BY category COLLATE NOCASE,level COLLATE NOCASE''',(sid,)).fetchall()
 categories={};levels={}
 for r in rows:
  cat=r['category'];lev=r['level'];n=int(r['questions'] or 0);ok=int(r['correct'] or 0)
  categories.setdefault(cat,{'category':cat,'questions':0,'correct':0,'attempts':0})
  categories[cat]['questions']+=n;categories[cat]['correct']+=ok;categories[cat]['attempts']+=int(r['attempts'] or 0)
  levels.setdefault(lev,{'level':lev,'questions':0,'correct':0})
  levels[lev]['questions']+=n;levels[lev]['correct']+=ok
 for x in categories.values():x['accuracy']=round(x['correct']*100/x['questions'],1) if x['questions'] else 0
 for x in levels.values():x['accuracy']=round(x['correct']*100/x['questions'],1) if x['questions'] else 0
 rankrow=c.execute('''SELECT position,total_students FROM (
  SELECT student_id,RANK() OVER (ORDER BY AVG(score) DESC) position,
  COUNT(*) OVER () total_students FROM attempts
  WHERE submitted_at IS NOT NULL GROUP BY student_id
 ) WHERE student_id=?''',(sid,)).fetchone()
 ranking=(f"#{int(rankrow['position'])} / {int(rankrow['total_students'])}") if rankrow else '—'
 c.close()
 return jsonify(overall_accuracy=accuracy,average_time_seconds=avg_seconds,day_streak=streak,
  ranking=ranking,tests_attempted=len(attempts),total_questions=total_questions,
  correct_answers=total_correct,categories=list(categories.values()),levels=list(levels.values()))

@app.get('/api/student/leaderboard')
@student_req
def leaderboard():
 c=db();rows=c.execute('SELECT s.name,COUNT(a.id) tests,ROUND(AVG(a.score),1) average FROM students s JOIN attempts a ON a.student_id=s.id AND a.submitted_at IS NOT NULL GROUP BY s.id ORDER BY average DESC,tests DESC LIMIT 50').fetchall();c.close();return jsonify(rows=[dict(r) for r in rows])
init_db()
if __name__=='__main__':app.run(host='127.0.0.1',port=int(os.getenv('PORT',5000)),debug=False)

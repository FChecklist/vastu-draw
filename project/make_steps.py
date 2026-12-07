# Builds project-steps.csv: every feature goes through the same proof checks.
import csv
D,P,C,G='User browser','User browser (phone and laptop)','Cloudflare (serverless)','Developer laptop + GitHub'
# profile -> list of (what I will do, how I check it)
KINDS={
 'ui':[('Write the rule for','Rule written in one page with an example; owner agrees'),('Build','Works with mouse on laptop'),('Make touch work for','Works with one finger on a real phone'),('Add undo and redo for','Undo returns the exact earlier drawing'),('Handle wrong input in','Empty, huge, negative and text values are refused politely'),('Save and reload','Close the browser, reopen: same result'),('Sync','Change on phone appears on laptop, and the reverse'),('Automated test for','Test fails when the feature is broken, passes when fixed')],
 'calc':[('Write the formula for','Formula and worked example approved by the Vastu expert'),('Build','Matches the hand-worked example'),('Test a rectangle with','Answer matches hand calculation within 0.5%'),('Test an L-shape and a slanted shape with','Answer matches hand calculation within 0.5%'),('Test rotation with','Same answer after turning 360 degrees'),('Test bad shapes with','Crossing lines or open outline give a clear message, no wrong number'),('Time on a low-cost phone:','Finishes under 200 ms'),('Automated test for','Test fails when the formula is changed')],
 'cloud':[('Design','Data stored is listed; nothing more than needed'),('Build','Works from laptop and phone'),('Block misuse of','Another user cannot read or change it'),('Rate limit','Repeated calls are refused'),('Handle network loss in','Retries; no duplicate and no loss'),('Check free-tier use of','Usage per user measured and written down'),('Log errors of','Error appears in logs without personal data'),('Automated test for','Test fails when the protection is removed')],
 'text':[('Write words for','Simple English, polite, no fear or promise'),('Show','Readable on a 360 px wide phone'),('Review','Owner approves'),('Proof-read','No spelling error; units and prices correct')],
}
PLAN=[
('1 Setup',G,'ui',[]),
]
M=[
('1 Setup','Foundation',G,'cloud',['code repository','automatic build and test','test copy of the site','live copy of the site','rollback to the last version','version number shown in app','error collection','backup of database']),
('2 App shell','Web app',P,'ui',['10-step screen layout','progress bar of 5 goals','install to home screen','offline opening of the app','local storage in the browser','.draw file format','save .draw to device','open .draw from device','project list','low-memory handling']),
('3 Input','Upload and trace',P,'ui',['photo capture','image upload','PDF first-page reading','DXF CAD reading','blank sheet','image shrink before use','straighten a tilted photo','tracing the boundary','inner walls','hand drawing with auto-straighten','one-length calibration','hide original']),
('4 Rooms','Rooms and sizes',D,'ui',['room naming','room width and length','ceiling height','feet and metres','door width and position','window width, height and sill','balcony','enclosed courtyard','stairs','shaft','lift','front and back yard','area colour by type','wall numbering','corner numbering']),
('5 Items','Place and edit',D,'ui',['item list by category','drag and drop','snap to wall','rotate','copy','delete','cooking gas top and colour','almirah material','wall colour per face','painting and type','items inside cupboards','underground tank, borewell, septic tank','overhead tank and floor slope','outside surroundings','facing arrows for bed, stove, desk, locker','drag handles for size','size lock','rulers and cursor marks','wall gap distances']),
('6 Views','Views',D,'ui',['top view','wall front view','main door view','any door view','outside side views','direction labels on views','eye height','3D cut-away (later)']),
('7 Maths','Vastu calculations',D,'calc',['centre of gravity','courtyard counted yes/no','balcony counted yes/no','stairs, shaft, lift counted yes/no','two-centre comparison','true north from 3 compass readings','16 direction zones','32 gate of a door','zone of a room','zone of an item','area per zone','extended and cut lines','plot reading','multistorey floors','expert rule lookup']),
('8 Chakra','Chakra and results',D,'ui',['chakra drawing','rotating the map by hand','typing the degree','entrance screen','area chart','client concern tick list','finding per direction','remedy from expert list','expert notes','before and after record']),
('9 Photos','Photos',P,'ui',['photo on a wall number','photo on a corner number','photo on an item','photo compression','photo delete','photo storage limit warning']),
('10 Login','Login and two devices',C,'cloud',['email 6-digit code','mobile number entry (unverified)','stay signed in','sign out','one mobile slot','one laptop slot','replace old device of same type','list of my devices','delete my account and data']),
('11 Sync','Phone and laptop sync',C,'cloud',['live connection','change list per object','conflict: same item edited twice','offline changes queue','first load on a second device','photo sync','sync status sign','storage per user limit']),
('12 Payment','Payment and packs',C,'cloud',['pack list and price','payment through Moneypenny, IT Services, Razorpay','payment confirmation from gateway','unlock after payment','project count in a pack','invoice','failed payment','credit on cancellation']),
('13 Report','Report',D,'ui',['PDF made in the browser','plan with chakra page','findings table page','photos page','expert name and signature','print layout','share the PDF']),
('14 Words','Pages and words',P,'text',['home page','free and paid table','button words on each of 10 steps','error messages','empty screens','help for step 1','help for step 2','help for step 3','help for step 5','help for step 6','terms page','privacy page','refund and credit page','contact page','payment screen','login screen','report disclaimer','sync messages','device-limit message','email with code']),
('15 Devices','Final device checks',P,'ui',['Android Chrome low-cost phone','Android Chrome recent phone','iPhone Safari','Windows Chrome','Windows Edge','Mac Safari','slow 3G network','full journey free user','full journey paid user','full journey on two devices together']),
]
rows=[]
for phase,mod,where,kind,items in M:
    for it in items:
        for what,check in KINDS[kind]:
            rows.append([len(rows)+1,phase,mod,f'{what} {it}',where,check,'Not started'])
with open('project-steps.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f);w.writerow(['No','Phase','Module','What I will do','Where','How I check','Status']);w.writerows(rows)
from collections import Counter
c=Counter(r[1] for r in rows)
print(len(rows),len(set(r[3] for r in rows)));[print(k,v) for k,v in c.items()]

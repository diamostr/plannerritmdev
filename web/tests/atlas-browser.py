from playwright.sync_api import sync_playwright
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
import os
k=datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).date().isoformat()
cols={c:[] for c in ['projects','tasks','events','habits','goals','journal','focus','mindmaps','reviews','days','settings','notifications','practices','sportplans','sportlog','bodylog']}
cols['projects']=[dict(id='p1',name='Работа',color='lavender'),dict(id='p2',name='Развитие',color='sky'),dict(id='p3',name='Здоровье',color='sage')]
cols['settings']=[dict(id='main',name='Дмитрий',theme='atlas',glassV1=True,city='',dayStart=8,dayEnd=22,focusMin=25,columns=[dict(id='idea',name='Идеи',color='lavender'),dict(id='planned',name='В планах',color='sky'),dict(id='done',name='Готово',color='sage')])]
cols['tasks']=[dict(id=f't{i}',title=n,status='done' if i in (0,1) else 'planned',due=k,priority=i%3,projectId='p'+str(i%3+1),tags=[],subtasks=[],comments=[],order=i) for i,n in enumerate(['Утренняя прогулка','Прочитать главу книги','Поработать над проектом','Написать статью','Разобрать заметки','Спланировать неделю'])]
cols['events']=[dict(id=f'e{i}',title=n,date=k,start=a,end=b,color=c,allDay=False) for i,(n,a,b,c) in enumerate([('Утренний фокус','09:00','10:00','sage'),('Работа над проектом','11:30','13:00','lavender'),('Перерыв','13:00','14:00','sand'),('Чтение и обучение','16:00','17:00','sky'),('Вечерняя тренировка','19:00','20:00','peach')])]
cols['sportlog']=[dict(id='l1',date=k,kind='walk',dayName='Прогулка',minutes=35,ts=1,sets=[],prs=[]),dict(id='l2',date=k,kind='yoga',dayName='Йога',minutes=25,ts=2,sets=[],prs=[])]
cols['habits']=[dict(id='water',name='Пить воду',icon='water_drop',target=8,unit='стак.',log={k:3},remindDefaulted=True,color='sky'),dict(id='read',name='Чтение',target=20,unit='стр.',log={k:20},remindDefaulted=True,color='lavender'),dict(id='med',name='Медитация',target=1,unit='',log={k:1},remindDefaulted=True,color='sage'),dict(id='train',name='Тренировка',target=1,unit='',log={},remindDefaulted=True,color='peach')]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'),headless=True,args=['--no-sandbox'])
    for width,height in [(1440,900),(990,760),(390,844)]:
        ctx=b.new_context(viewport=dict(width=width,height=height),timezone_id='Asia/Ho_Chi_Minh',has_touch=width<760,is_mobile=width<760)
        page=ctx.new_page();errors=[];writes=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            path=r.request.url.split('/api/',1)[1]
            if path=='state':return r.fulfill(json={'collections':cols,'dataDir':'test'})
            if r.request.method=='PUT':writes.append((path,r.request.post_data_json))
            return r.fulfill(json={'ok':True})
        import urllib.parse,mimetypes
        def static_route(r):
            path=urllib.parse.urlsplit(r.request.url).path
            if path.startswith('/api/'):return route(r)
            f=Path('web/src')/(path.lstrip('/') or 'index.html')
            if not f.is_file():return r.fulfill(status=404,body='not found')
            typ=mimetypes.guess_type(f)[0] or 'application/octet-stream'
            if f.suffix=='.js':typ='text/javascript'
            return r.fulfill(content_type=typ,body=f.read_bytes())
        page.route('http://test.local/**',static_route)
        page.goto('http://test.local/#today')
        page.locator('.atlas-today').wait_for(timeout=10000)
        assert page.locator('.atlas-progress .atlas-number').inner_text()=='44%',page.locator('.atlas-progress .atlas-number').inner_text()
        assert page.locator('[data-smart-bar]').count()==1
        assert page.locator('[data-act="voice-note"]').count()==1
        if os.getenv('ATLAS_SCREENSHOTS'):page.screenshot(path=f'atlas-{width}.png',full_page=True,animations='disabled')
        dim=page.locator('.atlas-today').evaluate('(e)=>({w:e.clientWidth,sw:e.scrollWidth})');print(width,dim)
        assert dim['sw']<=dim['w']+2,dim
        if width<760: assert page.evaluate('document.body.scrollWidth')<=width+2, page.evaluate('document.body.scrollWidth')
        page.locator('.atlas-primary [data-act="toggle-task"][data-id="t2"]').click()
        page.wait_for_function("document.querySelector('.atlas-progress .atlas-number').innerText==='56%'")
        page.wait_for_timeout(600)
        assert any(path.endswith('/t2') and v['status']=='done' for path,v in writes),writes
        if width==1440:
            # Navigate through the app shell and return; the old theme remains available.
            page.locator('.atlas-tasks-metric').click();page.wait_for_url('**/#/tasks')
            assert page.locator('html.atlas').count()==1
            page.locator('[data-go="sport"]').first.click();page.locator('.atlas-sport-hero').wait_for();assert '2 / 3 тренировок' in page.locator('.atlas-sport-value').inner_text()
            if os.getenv('ATLAS_SCREENSHOTS'):page.screenshot(path='atlas-sport.png',animations='disabled')
            page.locator('[data-go="today"]').first.click();page.locator('.atlas-today').wait_for()
            # Theme selector through the dedicated profile/default controls.
            page.locator('header [data-act="profile-open"]').click()
            page.locator('[data-act="theme"][data-v="animation"]').first.click()
            page.locator('.animation-today').wait_for()
            assert not page.locator('html.atlas').count()
        assert not errors,errors
        ctx.close()
    b.close()

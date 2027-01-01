"""Prints the frame script IosParityTest replays: JSON lines of {"at": ms, "frame": {...}}
(or "raw" text), in time order, covering every verb the demo answers. A last line with
only "at" sets how long the replay runs. Argument: the summary-card PNG.
"""
import json, hashlib, sys
png = open(sys.argv[1], 'rb').read()
png_hash = hashlib.sha256(png).hexdigest()
steps = []
def at(ms, t, **kw):
    kw = {'t': t, **kw}
    steps.append({'at': ms, 'frame': kw})

# reads
at(0, 'projects'); at(0, 'sidebar'); at(0, 'duplicateDefaults'); at(0, 'status', project='storefront')
at(0, 'terminals', project='storefront'); at(0, 'terminals', project='blog')
at(0, 'nope'); steps.append({'at': 0, 'raw': 'not json'}); steps.append({'at': 0, 'raw': '{"x":1}'})
at(100, 'services', project='storefront'); at(100, 'services', project='nope')
at(200, 'serviceLogs', project='storefront', paneIndex=0); at(200, 'serviceLogs', project='storefront', paneIndex=2)
at(200, 'serviceLogs', project='blog', paneIndex=0)
at(300, 'serviceLogsWatch', project='storefront', paneIndex=1)
at(5000, 'serviceLogsUnwatch', project='storefront', paneIndex=1)
at(300, 'fileChunk', project='storefront', path='package.json', offset=10, length=50, reqId='r1')
at(300, 'fileChunk', project='storefront', path='lib/x.go', reqId=7)
at(300, 'fileChunk', project='blog', path='README.md')
at(300, 'fileChunk', project='blog', path='docs/data.json')
at(300, 'fileChunk', project='blog', path='src/a.ts', offset=5)
at(300, 'fileChunk', project='storefront', path='components/CheckoutForm.tsx')
at(300, 'readFile', project='storefront', path='components/CheckoutForm.tsx'); at(300, 'readFile', project='blog')
at(400, 'listDirs', path='~/Projects/'); at(400, 'listDirs', path='/'); at(400, 'listDirs', path='  ')
at(400, 'listDirs', path='/Users'); at(400, 'listSshHosts')
at(400, 'listDirs', path='/srv/nope'); at(400, 'listDirs', path='~/Projects/blog')
# a folder made in the picker: inside the one shown, one whose name is taken, one that can't be
at(410, 'makeDir', path='~/Projects', name=' tides '); at(410, 'makeDir', path='~/Projects', name='Blog')
at(410, 'makeDir', path='~/Projects', name='a/b'); at(415, 'listDirs', path='~/Projects')
for i, (host, user, trust) in enumerate([
    ('staging', 'deploy', False), ('staging', 'root', False), ('web-1', 'deploy', False), ('web-1', 'deploy', True)]):
    at(420, 'checkSshProject', reqId=f'ssh-{i}', ssh={'host': host, 'user': user, 'port': 22}, trustHost=trust)
at(500, 'git', project='storefront'); at(500, 'git', project='nope')
for p in ['components/CheckoutForm.tsx', 'README.md', 'new.ts', 'app/checkout/page.tsx', 'lib/payments.ts']:
    at(500, 'gitDiff', project='storefront', path=p)
at(500, 'gitDiffs', project='storefront', paths=['lib/payments.ts', 'x.md'])
at(500, 'gitDiffs', project='blog', paths=['added.ts'])
at(600, 'gitBranches', project='storefront'); at(600, 'gitBranches', project='nope')
at(600, 'gitWatch', project='storefront')
# commit history
at(650, 'gitHistory', project='storefront', skip=0, limit=3)
at(650, 'gitHistory', project='storefront', skip=3, limit=3)
at(650, 'gitHistory', project='storefront', skip=6, limit=100)
at(650, 'gitHistory', project='storefront', skip=20, limit=100)
at(650, 'gitHistory', project='storefront'); at(650, 'gitHistory', project='storefront', limit=0)
at(650, 'gitHistory', project='blog', skip=0, limit=100); at(650, 'gitHistory', project='nope', skip=0, limit=100)
at(650, 'gitHistory', skip=0)
# searching it: words of the message, an author, a path, a hash, nothing found, not a repository
for q in ['cart badge', 'ALEX', 'components/', 'a1f3', 'a1f', 'no such commit', '']:
    at(655, 'gitHistorySearch', project='storefront', query=q)
at(655, 'gitHistorySearch', project='nope', query='cart'); at(655, 'gitHistorySearch', query='cart')
# the pull requests behind the branches
at(600, 'gitBranchPulls', project='storefront'); at(600, 'gitBranchPulls', project='blog')
at(600, 'gitBranchPulls', project='nope'); at(600, 'gitBranchPulls')
at(9600, 'gitBranchPulls', project='storefront')
at(660, 'gitChecks', project='storefront'); at(660, 'gitChecks', project='api-gateway')
at(660, 'gitChecks', project='blog'); at(660, 'gitChecks', project='nope')
at(660, 'gitCommitChecks', project='storefront'); at(660, 'gitCommitChecks', project='api-gateway')
at(660, 'gitCommitChecks', project='blog')
at(700, 'gitChecksRerun', project='storefront', runIds=['7001'])
at(1500, 'gitChecks', project='storefront'); at(8000, 'gitChecks', project='storefront')
# Merge When Checks Pass, armed while the re-run's checks run, shown, then cancelled
at(1600, 'gitMergePrWhenReady', project='storefront', number=42, title='Two-step checkout flow',
   method='squash', deleteBranch=True, bypass=False)
at(1700, 'gitChecks', project='storefront')
at(1800, 'gitMergePrCancel', project='storefront'); at(1900, 'gitMergePrCancel', project='blog')
# storefront's pull request is ready to merge once the re-run passed; merged, it has no CI
at(9000, 'gitMergePr', project='storefront', number=42, method='squash',
   head='4b8e2f1c9d0a7e3b5f6c8d2a1e0b9c7f3d5a6e84', deleteBranch=True)
at(9000, 'gitMergePr', project='api-gateway', method='merge'); at(9000, 'gitMergePr', number=42)
at(9500, 'gitChecks', project='storefront')
at(10500, 'gitChecks', project='storefront'); at(10500, 'gitChecks', project='api-gateway')
for h in ['a1f3c9e5b2d84f6a9c0e1b7d3f5a8c2e4b6d9f01', 'e5a8b2c4d6f0a1b3c5d7e9f2a4b6c8d0e1f3a167',
          'c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056', 'deadbeef', '8a2c4e6f0b1d3f5a7c9e2b4d6f8a0c1e3b5d7f90']:
    at(650, 'gitCommitFiles', project='storefront', hash=h)
at(650, 'gitCommitFiles', project='blog', hash='8a2c4e6f0b1d3f5a7c9e2b4d6f8a0c1e3b5d7f90')
at(650, 'gitCommitFiles', project='nope', hash='8a2c4e6f0b1d3f5a7c9e2b4d6f8a0c1e3b5d7f90')
at(650, 'gitCommitFiles', project='storefront')
for h, p, old in [('a1f3c9e5b2d84f6a9c0e1b7d3f5a8c2e4b6d9f01', 'components/CheckoutForm.tsx', None),
                  ('a1f3c9e5b2d84f6a9c0e1b7d3f5a8c2e4b6d9f01', 'components/StepIndicator.tsx', None),
                  ('e5a8b2c4d6f0a1b3c5d7e9f2a4b6c8d0e1f3a167', 'app/cart/page.tsx', 'app/cart.tsx'),
                  ('c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056', 'public/cart-icon.png', None),
                  ('51c7d3a8f0e2b4c6d9a1e3f5b7c0d2e4f6a8b945', 'package-lock.json', None),
                  ('0d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d78', 'README.md', None),
                  ('a1f3c9e5b2d84f6a9c0e1b7d3f5a8c2e4b6d9f01', 'nope.ts', None),
                  ('deadbeef', 'README.md', None)]:
    kw = {'oldPath': old} if old else {}
    at(650, 'gitCommitPatch', project='storefront', hash=h, path=p, **kw)
at(650, 'gitCommitPatch', project='blog', hash='8a2c4e6f0b1d3f5a7c9e2b4d6f8a0c1e3b5d7f90', path='README.md')
at(650, 'gitCommitPatch', project='storefront', hash='a1f3c9e5b2d84f6a9c0e1b7d3f5a8c2e4b6d9f01')
# the cart icon a commit changed, before and after
at(650, 'gitCommitFiles', project='storefront', hash='9e04bb21d7f3a5c8e6b0d4f2a1c9e7b5d3f8a634')
for h, side in [('9e04bb21d7f3a5c8e6b0d4f2a1c9e7b5d3f8a634', 'old'), ('9e04bb21d7f3a5c8e6b0d4f2a1c9e7b5d3f8a634', 'new'),
                ('c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056', 'new'), ('c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056', 'old')]:
    at(650, 'fileChunk', project='storefront', path='public/cart-icon.png', reqId=side,
       git={'from': 'commit', 'commit': h, 'side': side})
at(700, 'gitGenMessage', project='storefront', files=['lib/payments.ts'])
at(700, 'gitGenMessage', project='blog', files=['README.md', 'docs/a.md'])
at(700, 'gitGenMessage', project='blog', files=['app/page.tsx'])
at(700, 'gitGenMessage', project='blog', files=['src/x.ts'])
at(700, 'gitGenMessage', project='blog', files=['src/x.ts', 'y.go'])
at(700, 'gitGenPr', project='storefront'); at(700, 'gitGenPr', project='blog')
at(800, 'jobs'); at(800, 'jobHistory', project='storefront', jobId='nightly-tests')
at(800, 'jobConfig', project='blog', jobId='weekly-deps'); at(800, 'jobConfig', project='x', jobId='y')
at(800, 'jobLiveOutput', project='storefront', jobId='nightly-tests')
at(900, 'memory', project='storefront'); at(900, 'memory', project='blog'); at(900, 'memory', project='api-gateway')
at(900, 'memory', project='mobile-app')
at(900, 'memorySession', project='storefront', name='checkout-redesign')
at(900, 'memorySession', project='storefront', name='gone')
for q in ['Typo  SKU', 'cold run', 'product-search', 'zzz', '  ']:
    at(900, 'memorySearch', project='storefront', query=q)
at(900, 'memorySearch', project='storefront-2', query='stripe'); at(900, 'memorySearch', project='blog', query='a')
at(1000, 'notesChats', project='storefront'); at(1000, 'notesChats', project='blog')
at(1000, 'notesChats', project='api-gateway')
at(1500, 'notesMessages', project='storefront', chatId='chat-1', limit=50)
at(2000, 'notesMessages', project='storefront', chatId='chat-1', limit=50, beforeId='note-6')
at(2000, 'notesMessages', project='storefront', chatId='chat-56')
at(2000, 'notesSearch', project='storefront', query='mock')
at(2000, 'notesSearch', project='storefront', query='  ')
at(2000, 'notesSearch', project='storefront', query='the', limit=5)
# by every word, and by an attached file's name
at(2000, 'notesSearch', project='storefront', query='SPINNER  slow'); at(2000, 'notesSearch', project='storefront', query='spinner nowhere')
at(2000, 'notesSearch', project='storefront', query='summary-card.png')
at(2000, 'notesAttachment', project='storefront', hash='nope')
at(2100, 'stats', days=7); at(2100, 'stats', days=0); at(2100, 'stats', days=30)
at(2200, 'limits')
at(2300, 'claudeAccounts'); at(2300, 'codexAccounts'); at(2300, 'historyQuery'); at(2300, 'historyQuery', project='storefront', search='Checkout')
at(2300, 'historyQuery', search='  BUTTON checkout'); at(2300, 'historyQuery', search='"on mobile"'); at(2300, 'historyQuery', search='storefront payment')
at(2300, 'historyFolders'); at(2300, 'history', project='storefront', q=''); at(2300, 'history', project='storefront', q='CHECKOUT')
at(2400, 'composerActions'); at(2400, 'slash', id='demo-storefront-claude', project='storefront')
at(2400, 'slash', id='demo-storefront-1', project='storefront')
for p in ['storefront', 'blog', 'api-gateway', 'mobile-app', 'design-system', 'zzz']:
    at(2400, 'mentions', project=p)
at(2500, 'transform', reqId='t1', text='can you please just fix the checkout   form. it is very slow', instruction='Make this text shorter and more concise.', variants=5)
at(2500, 'transform', reqId=9, text='hey i want you to add tests', instruction='Fix the grammar and spelling of this text.', variants=2)
at(2500, 'transform', reqId='t3', text="don't break it", instruction='Make this text more detailed and specific.', variants=7)
at(2500, 'transform', reqId='t4', text='', instruction='Improve the writing', variants=0)
for l in ['project', 'repo', 'global']:
    at(2500, 'readConfig', project='storefront', layer=l)
    at(2500, 'readConfig', project='blog', layer=l)
at(2500, 'readConfig', project='api-gateway', layer='project'); at(2500, 'readConfig', project='nope', layer='project')
at(2600, 'actionBody', project='storefront', key='test'); at(2600, 'actionBody', project='api-gateway', key='release')
at(2600, 'actionBody', project='blog', key='new-post'); at(2600, 'actionBody', project='blog', key='nope')
at(2600, 'serviceBody', project='storefront', key='web'); at(2600, 'serviceBody', project='storefront', key='nope')
at(2600, 'actionBody', project='api-gateway', key='stars')
# an action's popup: the sample page and its data; an action without one, a missing project
at(2700, 'actionPopup', project='api-gateway', action='stars'); at(2700, 'actionPopup', project='api-gateway', action='stars', fresh=True)
at(2700, 'actionPopup', project='api-gateway', action='test'); at(2700, 'actionPopup', project='nope', action='stars')
at(2700, 'actionApp', project='api-gateway', action='stars'); at(2700, 'actionApp', project='api-gateway', action='test')
at(2700, 'actionApp', project='api-gateway', action='releases'); at(2700, 'actionPopup', project='api-gateway', action='releases')

# shell
at(3000, 'sub', id='demo-storefront-1')
at(3050, 'in', id='demo-storefront-1', d='ls\r')
at(3100, 'in', id='demo-storefront-1', d='git status\r')
at(3150, 'in', id='demo-storefront-1', d='npm test\r')
# Tell me when it finishes: asked while it runs, which takes no typing but Ctrl-C, and
# again once it's over
at(3160, 'tellWhen', project='storefront', terminal='demo-storefront-1', run='demo-1'); at(3160, 'tellWhenList')
at(3170, 'in', id='demo-storefront-1', d='ls\r'); at(3190, 'in', id='demo-storefront-1', d='\x03')
at(3195, 'tellWhen', project='storefront', terminal='demo-storefront-1', run='demo-1')
at(3200, 'in', id='demo-storefront-1', d='echo hello world\r')
at(3250, 'in', id='demo-storefront-1', d='foo bar\r')
at(3300, 'in', id='demo-storefront-1', d='git log\r')
at(3350, 'in', id='demo-storefront-1', d='git push\r')
at(3400, 'in', id='demo-storefront-1', d='abc\x7f\x7fx\x1b[A\x1b]0;title\x07\x03')
at(3450, 'in', id='demo-storefront-1', d='claude\rpwd\rwhoami\r\r')
at(3500, 'in', id='demo-storefront-1', d='npm run dev\rnpm run lint\r')
at(3550, 'in', id='demo-storefront-1', d='café \U0001F600\x7f\r')
at(3600, 'in', id='demo-storefront-1', d='\u0000ignored')
at(3650, 'resize', id='demo-storefront-1', cols=100, rows=30)
at(3700, 'unsub', id='demo-storefront-1')
at(3800, 'claim', id='demo-storefront-1')

# claude
at(3900, 'conversationWatch', id='demo-storefront-claude', project='storefront')
at(4000, 'sub', id='demo-storefront-claude')
# a subagent's own chat, watched from before Claude sends it off until it's back, and
# one Claude never sent
at(4050, 'conversationWatch', id='demo-storefront-claude', project='storefront', agent='demo-storefront-claude/explore-tests')
at(4050, 'conversationWatch', id='demo-storefront-claude', project='storefront', agent='demo-storefront-claude/nope')
at(4050, 'conversationUnwatch', id='demo-storefront-claude', agent='demo-storefront-claude/nope')
at(4500, 'in', id='demo-storefront-claude', d='hi there\x7f\x7f\x7fe\r')
at(42000, 'in', id='demo-storefront-claude', d='\x1b[200~Add tests\rand docs\x1b[201~')
at(42100, 'in', id='demo-storefront-claude', d='\r')
at(42500, 'in', id='demo-storefront-claude', d='queued\r')
# the dialog Claude waits on (Waiting since 44300), and picks from it
at(44400, 'agentDialog', project='storefront', terminalId='demo-storefront-claude')
at(44400, 'agentDialog', project='storefront', terminalId='demo-storefront-1', reqId='d1')
at(44400, 'agentDialog', project='nope', terminalId='x')
for i, (k, v) in enumerate([('ts', 5), ('dialog', '0123456789abcdef'), ('option', '9'), ('terminalId', 'demo-storefront-1')]):
    pick = {'project': 'storefront', 'terminalId': 'demo-storefront-claude', 'key': 'claude_code_demo-storefront-claude',
            'ts': 1792089044423, 'action': 'pick', 'option': '1', 'dialog': 'demo-cart-badge', 'reqId': 'k%d' % i}
    pick[k] = v
    at(44450, 'answerAgent', **pick)
for i, (k, v) in enumerate([('option', '1'), ('approve', True), ('text', ' \n '), ('ts', 5)]):
    write = {'project': 'storefront', 'terminalId': 'demo-storefront-claude', 'key': 'claude_code_demo-storefront-claude',
             'ts': 1792089043823, 'action': 'input', 'option': '3', 'dialog': 'demo-cart-badge', 'text': 'Step names',
             'reqId': 'w%d' % i}
    write[k] = v
    at(44450, 'answerAgent', **write)
at(44500, 'answerAgent', project='storefront', terminalId='demo-storefront-claude', key='claude_code_demo-storefront-claude',
   ts=1792089044423, action='pick', option='1', dialog='demo-cart-badge', reqId='k9')
at(44900, 'agentDialog', project='storefront', terminalId='demo-storefront-claude')
at(45000, 'in', id='demo-storefront-claude', d='more\r')
at(47100, 'agentDialog', project='storefront', terminalId='demo-storefront-claude')
at(47000, 'status', project='storefront')
at(47000, 'clearStatus', project='storefront', paneId='demo-storefront-claude', value='Waiting')
at(47000, 'clearStatus', project='storefront', paneId='demo-storefront-claude', value='Waiting')
at(47100, 'sub', id='demo-storefront-claude')
at(47200, 'unsub', id='demo-storefront-claude')
at(47200, 'conversationUnwatch', id='demo-storefront-claude')
at(47200, 'conversationUnwatch', id='demo-storefront-claude', agent='demo-storefront-claude/explore-tests')
# its conversation, followed until then and read back: a step's detail, one long gone
at(47300, 'conversationWatch', id='demo-storefront-claude', project='storefront')
at(47300, 'conversationUnwatch', id='demo-storefront-claude'); at(47300, 'conversationWatch')
for item in ['payments', 'test', 'done', 'nope']:
    at(47400, 'conversationDetail', id='demo-storefront-claude', project='storefront',
       item='demo-storefront-claude/' + item, reqId='c-' + item)
at(47400, 'conversationPage', id='demo-storefront-claude', project='storefront', before='demo-storefront-claude/ask', reqId='c-p')
# two of its messages pinned, the later one first, and one taken off
at(47450, 'conversationPin', id='demo-storefront-claude', project='storefront', item='demo-storefront-claude/done',
   at=1792089040000, text='Done — **checkout** is now a two-step flow:\n\n- **lib/payments.ts** — payments', reqId='c-1')
at(47450, 'conversationPin', id='demo-storefront-claude', project='storefront', item='demo-storefront-claude/ask',
   text='Implement the checkout redesign', reqId='c-2')
at(47450, 'conversationUnpin', id='demo-storefront-claude', project='storefront', item='demo-storefront-claude/done', reqId='c-3')
# videos of two of its answers: one made while the chat is followed, then again in High,
# one stopped, then the sample's own bytes
at(48000, 'conversationWatch', id='demo-storefront-claude', project='storefront')
at(48100, 'answerVideo', id='demo-storefront-claude', project='storefront', item='demo-storefront-claude/done', depth='steps', reqId='v-1')
at(49000, 'answerVideo', id='demo-storefront-claude', project='storefront', item='demo-storefront-claude/ask', depth='idea', reqId='v-2')
at(53000, 'answerVideoRemove', id='demo-storefront-claude', video='demo-video-2', reqId='v-3')
at(60200, 'answerVideoRemake', id='demo-storefront-claude', project='storefront', video='demo-video-1', quality='high', reqId='v-6')
# made again and stopped, then started over and stopped: the finished one is back both times
at(63300, 'answerVideoRemake', id='demo-storefront-claude', project='storefront', video='demo-video-3', quality='low', reqId='v-7')
at(63350, 'answerVideoRemove', id='demo-storefront-claude', video='demo-video-4', reqId='v-8')
at(63400, 'answerVideo', id='demo-storefront-claude', project='storefront', item='demo-storefront-claude/done', depth='idea', reqId='v-9')
at(63450, 'answerVideoRemove', id='demo-storefront-claude', video='demo-video-5', reqId='v-10')
at(63500, 'conversationUnwatch', id='demo-storefront-claude')
# a video asked for in the chat, which its agent makes, and the chat read again once it's ready
at(64000, 'conversationWatch', id='demo-storefront-claude', project='storefront')
at(64100, 'in', id='demo-storefront-claude', d='/explaincast Show the new checkout --quality low\r')
at(78000, 'conversationUnwatch', id='demo-storefront-claude')
at(78100, 'conversationWatch', id='demo-storefront-claude', project='storefront')
at(78200, 'conversationUnwatch', id='demo-storefront-claude')
SAMPLE = '/Users/demo/Movies/explaincast/why-checkout-checks-your-coupon-twice/'
at(61600, 'fileChunk', project='storefront', path=SAMPLE + 'why-checkout-checks-your-coupon-twice.mp4', offset=0, length=64, reqId='v-4')
at(61600, 'fileChunk', project='storefront', path=SAMPLE + 'frames/04-again.jpg', offset=0, length=64, reqId='v-5')
# the mode its Claude is in, switched: to one it has, to one it can't offer, and in a tab without Claude
at(47460, 'setAgentMode', project='storefront', terminalId='demo-storefront-claude', mode='plan', reqId='m1')
at(47460, 'setAgentMode', project='storefront', terminalId='demo-storefront-claude', mode='auto', reqId='m2')
at(47460, 'setAgentMode', project='mobile-app', terminalId='demo-mobile-app-codex', mode='plan', reqId='m3')
# what its agent runs on, switched: another model, a level, Ultracode on and off, and in a tab with no agent
at(47460, 'chatModel', project='storefront', terminalId='demo-storefront-claude', reqId='cm1')
at(47460, 'setChatModel', project='storefront', terminalId='demo-storefront-claude', model='opus', effort='', reqId='cm2')
at(47460, 'setChatModel', project='mobile-app', terminalId='demo-mobile-app-codex', model='', effort='xhigh', reqId='cm3')
at(47470, 'setChatModel', project='storefront', terminalId='demo-storefront-claude', model='', effort='ultracode', reqId='cm4')
at(47480, 'setChatModel', project='storefront', terminalId='demo-storefront-claude', model='', effort='ultracode', reqId='cm5')
at(47480, 'chatModel', project='storefront', terminalId='nope', reqId='cm6')
# going back to before a prompt: one it doesn't hold, then one it does
at(47500, 'rewindAgent', project='storefront', terminalId='demo-storefront-claude', prompt='nope', skip=0,
   restore='conversation', reqId='r1')
at(47600, 'rewindAgent', project='storefront', terminalId='demo-storefront-claude', prompt='more', skip=0,
   restore='both', reqId='r2')
# while it answers, a rewind waits for it, unless it asks to stop the turn first
at(47700, 'in', id='demo-storefront-claude', d='again\r')
at(47800, 'rewindAgent', project='storefront', terminalId='demo-storefront-claude', prompt='again', skip=0,
   restore='conversation', reqId='r3')
at(47900, 'rewindAgent', project='storefront', terminalId='demo-storefront-claude', prompt='again', skip=0,
   restore='conversation', stop=True, reqId='r4')

# lifecycle
at(5000, 'start', name='api-gateway', profile='')
at(5000, 'toggleService', name='storefront', service='worker')
# the worker, started on its own, crashes on its first job: its pane and log stay,
# and starting it again (the phone's Restart) runs it, until it crashes again
at(9000, 'services', project='storefront'); at(9000, 'serviceLogs', project='storefront', paneIndex=2)
at(9100, 'toggleService', name='storefront', service='worker')
at(10500, 'services', project='storefront')
at(13000, 'services', project='storefront')
at(5000, 'start', name='nope')

# background actions
at(7000, 'runActionBackground', project='api-gateway', action='test', inputValues={}, runId='run-1')
at(7000, 'actionBgOutput', project='api-gateway', runId='run-1')
at(9500, 'actionBgOutput', project='api-gateway', runId='run-1')
at(13500, 'actionBgOutput', project='api-gateway', runId='run-1')
at(13500, 'backgroundRuns', project='api-gateway')
at(14000, 'runActionBackground', project='blog', action='new-post', inputValues={'title': 'Hello World!'}, runId='run-2')
at(14000, 'runActionBackground', project='blog', action='nope', inputValues={}, runId='run-x')
at(14500, 'cancelActionBackground', runId='run-2')
at(15000, 'actionBgOutput', project='blog', runId='run-2')
at(15000, 'actionBgOutput', project='blog', runId='nope')
at(15000, 'runActionBackground', project='mobile-app', action='clean', inputValues={}, runId='run-3')
at(15000, 'runAction', project='storefront', action='lint', inputValues={})
at(15000, 'runAction', project='storefront', action='fix-tests', inputValues={})
at(15000, 'runAction', project='storefront', action='nope')
at(16500, 'terminals', project='storefront')
at(21000, 'backgroundRuns', project='mobile-app')
# the Releases app's button runs Release (`lpm.run`)
at(15000, 'runActionBackground', project='api-gateway', action='release', inputValues={}, runId='run-4')
at(21000, 'actionBgOutput', project='api-gateway', runId='run-4')

# jobs
at(17000, 'runJob', project='storefront', jobId='nightly-tests')
at(17000, 'runJob', project='storefront', jobId='nope')
at(17500, 'jobLiveOutput', project='storefront', jobId='nightly-tests')
at(20000, 'jobLiveOutput', project='storefront', jobId='nightly-tests')
at(26000, 'jobs'); at(26000, 'jobHistory', project='storefront', jobId='nightly-tests')
at(26100, 'markJobSeen', project='storefront', jobId='nightly-tests')
at(26200, 'sendJobFollowup', project='blog', jobId='weekly-deps', at=0, message='Is it safe?')
at(26300, 'sendJobFollowup', project='blog', jobId='weekly-deps', at=0, message='again')
at(33000, 'jobHistory', project='blog', jobId='weekly-deps')
at(800, 'jobHistory', project='blog', jobId='release-notes')
at(26400, 'dismissJobQuestion', project='blog', jobId='release-notes', askId='nope')
at(26400, 'answerJobQuestion', project='blog', jobId='release-notes', askId='release-notes-v24', answers={'q1': True})
at(26450, 'answerJobQuestion', project='blog', jobId='release-notes', askId='release-notes-v24', answers={'q1': False})
at(26450, 'jobs')
at(33000, 'jobHistory', project='blog', jobId='release-notes')
at(33000, 'saveJob', id='hourly', source='project', project='storefront', job={'label': 'Hourly check', 'emoji': '⏱', 'schedule': {'every': '2h-4h'}, 'run': {'prompt': 'Check', 'agent': 'Codex', 'effort': 'HIGH'}})
at(33000, 'saveJob', id='window', source='global', job={'label': 'Window', 'schedule': {'at': '09:00', 'until': '17:00', 'times': 3, 'days': ['MON', 'wed']}, 'run': {'cmd': 'make'}})
at(33000, 'saveJob', id='daily2', source='project', project='blog', job={'label': 'Daily', 'schedule': {'every': 2}, 'run': {'action': 'new-post'}})
at(33000, 'saveJob', id='manual1', source='project', project='blog', job={'label': 'Manual', 'schedule': {'manual': True}, 'run': {'cmd': 'ls'}})
at(33000, 'saveJob', id='', source='global', job={})
at(33100, 'jobs')
at(33100, 'jobConfig', project='storefront', jobId='hourly')
at(33100, 'jobConfig', project='storefront', jobId='nightly-tests')
at(33200, 'setJobEnabled', project='storefront', jobId='nightly-tests', enabled=False)
at(33200, 'setJobEnabled', project='blog', jobId='weekly-deps', enabled=True)
at(33300, 'deleteJob', id='manual1', source='project', project='blog')
at(33400, 'runJob', project='blog', jobId='daily2')
at(34000, 'stopJob', project='blog', jobId='daily2')
at(34100, 'takeOverJob', project='blog', jobId='daily2')
at(34100, 'markAllJobsSeen')
at(34200, 'jobs')
at(34200, 'jobHistory', project='blog', jobId='daily2')

# git auto
at(34000, 'gitCheckout', project='storefront', branch='main', remote='')
# one change of the checkout form goes in, then the same picks again for a file that has moved on
for ms in [34000, 34400]:
    at(ms, 'gitCommit', project='storefront', message='m', files=[],
       parts=[{'path': 'components/CheckoutForm.tsx', 'stamp': 'demo-1775', 'parts': [0, 2]}])
at(34800, 'gitDiff', project='storefront', path='components/CheckoutForm.tsx')
at(35000, 'gitAuto', project='storefront', kind='pr', nonce='n1')
at(35100, 'gitAuto', project='storefront', kind='pr', nonce='n2')
at(35200, 'gitAutoState', project='storefront')
at(45000, 'gitAutoState', project='storefront'); at(45000, 'git', project='storefront')
at(46000, 'gitAuto', project='blog', kind='commit', nonce='n3')
at(46000, 'gitAuto', project='nope', kind='commit', nonce='n4')
at(46000, 'gitAuto', project='mobile-app', kind='weird', nonce='n5')
at(46000, 'gitAuto', project='api-gateway', kind='pr', nonce='n6')
at(48000, 'gitCheckout', project='storefront', branch='main', remote='')
at(48000, 'gitCheckout', project='storefront', branch='fix/cart-badge', remote='')
at(49000, 'gitCreateBranch', project='storefront', name=' feat/new thing ')
at(49000, 'gitCreateBranch', project='storefront', name='')
at(49900, 'git', project='storefront')
at(49000, 'gitCreateBranch', project='storefront', name='main')
at(50000, 'gitBranches', project='storefront')
at(50000, 'gitAutoPullUndo', project='api-gateway'); at(50000, 'gitAutoPullUndo', project='blog')
at(51000, 'git', project='api-gateway')
at(51000, 'setAutoPull', project='mobile-app', value=True)
at(51000, 'setAutoPull', project='design-system', value=None)
at(51000, 'setWorkStatus', project='storefront', status={'state': 'custom', 'label': 'QA', 'emoji': '🧪', 'note': ' check '})
at(51000, 'setWorkStatus', project='blog', status={'state': 'blocked', 'note': 'waiting on design'})
at(51000, 'setWorkStatus', project='blog', status={'state': 'custom'})
at(51000, 'setWorkStatus', project='mobile-app', status={'state': 'done'})
at(51050, 'setWorkStatus', project='mobile-app', status=None)
at(51100, 'projects')
at(51200, 'gitAuto', project='storefront', kind='commitPush', nonce='n7')
at(51300, 'gitAutoCancel', project='storefront')
at(53000, 'gitAutoState', project='storefront')

# creation
at(52000, 'createProject', name='my-app'); at(52000, 'createProject', name=''); at(52000, 'createProject', name='storefront')
at(52000, 'createSshProject', name='remote-box', ssh={'host': 'box.local', 'user': 'me'})
at(52000, 'createSshProject', name='remote-2', ssh={'host': ''})
at(52000, 'cloneProject', name='cloned', url=' https://github.com/x/y ')
at(52000, 'cloneProject', name='cloned2', url='  ')
at(52500, 'duplicate', name='storefront', count=2, labels=['', 'Feature X'], abouts=['', ' Ticket https://acme.atlassian.net/browse/SHOP-7 '], groupName='Copies', runMode='command', command=' npm run lint ', excludeUncommitted=True, pullLatest=False, reinstallDeps=True)
at(52500, 'duplicate', name='nope')
at(52600, 'duplicate', name='blog', count=1, runMode='action', action='new-post')
at(52600, 'duplicateDefaults')
at(55000, 'projects'); at(55000, 'sidebar'); at(55000, 'terminals', project='storefront-2')
at(55000, 'terminals', project='feature-x'); at(55000, 'git', project='feature-x')
at(55100, 'sub', id='demo-storefront-2-1'); at(55200, 'unsub', id='demo-storefront-2-1')
at(56000, 'memory', project='storefront-2'); at(56000, 'readConfig', project='storefront-2', layer='project')
at(56000, 'mentions', project='feature-x')
at(56500, 'sidebarCreateFolder', name='Side Projects'); at(56500, 'sidebarCreateFolder', name='side projects')
at(56500, 'sidebarMoveProject', project='my-app', folder='Side Projects')
at(56500, 'sidebarMoveProject', project='remote-box', folder='New Folder!')
at(56500, 'sidebarRenameFolder', name='side PROJECTS', newName='Side Stuff')
at(56500, 'sidebarDeleteFolder', name='Client Work')
at(56500, 'sidebarMoveProject', project='my-app', folder='')
at(56600, 'sidebarPin', project='storefront', pinned=True); at(56600, 'sidebarPin', project='blog')
at(56600, 'sidebarPin', project='api-gateway', pinned=True); at(56600, 'sidebarPin', project='storefront', pinned=False)
at(56600, 'sidebarPin', project='storefront', pinned=True); at(56600, 'sidebarPin', project='api-gateway', pinned=0)
at(56600, 'sidebarPin', project='gone', pinned=True); at(56600, 'sidebarPin', pinned=True)
at(56700, 'sidebar'); at(56700, 'projects')
at(56800, 'gitHistory', project='my-app', skip=0, limit=100); at(56800, 'gitHistory', project='storefront-2', skip=0, limit=100)
at(56800, 'gitHistory', project='remote-box', skip=0, limit=100)

# config edits
at(57000, 'saveService', project='storefront', key='web', previousKey='', payload={'cmd': 'npm run dev -- -p 3001', 'port': 3001, 'cwd': 'apps/web', 'dependsOn': ['api'], 'env': {'NODE_ENV': 'development', 'A': 'b: c'}})
at(57000, 'saveService', project='storefront', key='api2', previousKey='api', payload={'cmd': 'npm run api', 'port': 4001})
at(57000, 'saveService', project='nope', key='x', payload={})
at(57500, 'readConfig', project='storefront', layer='project')
at(57500, 'serviceBody', project='storefront', key='web')
at(57500, 'saveProfile', project='storefront', name='backend', services=['api2', 'worker'])
at(57550, 'saveProfile', project='storefront', name='server', previousName='backend', services=['api2'])
at(57600, 'saveAction', project='storefront', key='deploy', payload={'label': 'Deploy', 'cmd': 'npm run deploy', 'confirm': True, 'inputs': [{'key': 'env', 'label': 'Environment', 'type': 'select', 'options': ['staging', 'prod'], 'required': True}], 'actions': {'staging': {'label': 'Staging', 'cmd': 'deploy staging'}, 'prod': {'cmd': 'deploy prod'}}})
at(57600, 'saveAction', project='storefront', key='a:b', payload={'cmd': 'x'})
# Today's phones send inputs as the mapping the desktop writes, and {} once all are removed.
at(57650, 'saveAction', project='blog', key='publish', payload={'label': 'Publish', 'cmd': 'npm run publish -- {{target}} {{note}}', 'inputs': {'target': {'label': 'Target', 'type': 'radio', 'options': ['draft', {'label': 'Live site', 'value': 'live'}], 'default': 'draft', 'required': True, 'position': 1}, 'note': {'label': 'note', 'placeholder': 'Why now', 'persist': True, 'position': 2}}})
at(57650, 'saveAction', project='blog', key='new-post', payload={'label': 'New post', 'type': 'background', 'cmd': 'npm run new-post', 'inputs': {}})
at(57700, 'saveAction', project='api-gateway', key='release', payload={'label': '🚀 Release · {{git.tag}} · {{git.tagAge}}', 'cmd': './scripts/release.sh', 'type': 'background'})
at(57700, 'saveAction', project='api-gateway', key='test2', previousKey='test', payload={'cmd': 'go test -race ./...', 'emoji': '🧪', 'label': 'true'})
# an edit that keeps the popup keeps its card; one that changes it carries what the config says
stars = {'label': 'Stars', 'cmd': 'gh api repos/example/api-gateway --jq .stargazers_count', 'type': 'background',
         'popup': {'html': 'popups/stars.html', 'data': '$(node scripts/stars.mjs)', 'title': 'GitHub stars', 'size': '380x200'}}
at(57700, 'saveAction', project='api-gateway', key='stars', payload=stars)
at(58000, 'readConfig', project='storefront', layer='project'); at(58000, 'readConfig', project='api-gateway', layer='project')
at(58000, 'readConfig', project='blog', layer='project'); at(58000, 'readConfig', project='remote-box', layer='repo')
at(58100, 'actionBody', project='storefront', key='deploy:staging'); at(58100, 'actionBody', project='storefront', key='deploy')
at(58100, 'actionBody', project='api-gateway', key='release'); at(58100, 'actionBody', project='api-gateway', key='stars')
at(58150, 'actionPopup', project='api-gateway', action='stars')
at(58200, 'saveAction', project='api-gateway', key='stars', payload=dict(stars, popup=dict(stars['popup'], title='Stars by month')))
at(58300, 'actionPopup', project='api-gateway', action='stars')
at(58100, 'actionBody', project='blog', key='publish'); at(58100, 'actionBody', project='blog', key='new-post')
at(58200, 'deleteService', project='storefront', key='worker'); at(58200, 'deleteProfile', project='storefront', name='server')
at(58200, 'deleteAction', project='storefront', key='lint')
at(58200, 'deleteService', project='storefront', key='api2')
at(58500, 'projects'); at(58500, 'readConfig', project='storefront', layer='project')
at(58500, 'serviceBody', project='storefront', key='web')
at(59000, 'saveConfig', project='storefront', layer='project', content='x: 1')
at(59000, 'saveConfig', project='storefront', layer='global', content='y: 2')
at(59000, 'saveConfig', project='nope', layer='global', content='y: 2')
at(59500, 'readConfig', project='storefront', layer='project'); at(59500, 'readConfig', project='storefront-2', layer='project')
at(59500, 'readConfig', project='blog', layer='global')

# memory
at(59500, 'memorySave', project='storefront', name='new-session', content='# New one\nhello', baseline='')
at(59500, 'memorySave', project='storefront', name='Bad Name', content='x')
at(59500, 'memorySave', project='storefront', name='checkout-redesign', content='x', baseline='stale')
at(59600, 'memorySave', project='storefront-2', name='payments-module', content='  #  \n# Payments v2 \nbody')
at(59700, 'memorySave', project='blog', name='blog-notes', content='no title here')
at(61000, 'memory', project='storefront'); at(61000, 'memoryDelete', project='storefront', name='cart-badge-bug')
at(61000, 'memory', project='blog'); at(61500, 'memory', project='storefront')

# notes
at(61500, 'notesCreateChat', project='storefront', title='  Launch  ')
at(61500, 'notesCreateChat', project='storefront', title='   ')
at(61500, 'notesAddMessage', project='storefront', chatId='chat-1', text='New note')
at(61500, 'notesAddMessage', project='storefront', chatId='chat-1', text='With file', attachments=[{'data': 'aGVsbG8=', 'name': 'a.txt', 'mimeType': 'text/plain'}])
at(61500, 'notesAddMessage', project='storefront', chatId='chat-1', text='bad', attachments=[{'data': 'abc'}])
at(61500, 'notesAddMessage', project='storefront', chatId='chat-x', text='bad chat')
at(62500, 'notesEditMessage', project='storefront', id='note-2', text='Edited mock note')
at(62500, 'notesEditMessage', project='storefront', id='note-x', text='x')
at(62500, 'notesDeleteMessage', project='storefront', id='note-3')
at(62500, 'notesRenameChat', project='storefront', chatId='chat-56', title='Ideas 2')
at(62500, 'notesRenameChat', project='storefront', chatId='chat-x', title='x')
at(62500, 'notesDeleteChat', project='storefront', chatId='chat-65')
at(62500, 'notesPinChat', project='storefront', chatId='chat-56', pinned=True)
at(62500, 'notesPinChat', project='storefront', chatId='chat-x', pinned=True)
at(63500, 'notesChats', project='storefront'); at(63500, 'notesSearch', project='storefront', query='EDITED')
at(63500, 'notesMessages', project='storefront', chatId='chat-1', limit=3)
at(63500, 'notesDeleteChat', project='storefront', chatId='chat-1')
at(64500, 'notesAttachment', project='storefront', hash=png_hash + 'x')
at(64500, 'notesChats', project='storefront')
at(64600, 'notesPinChat', project='storefront', chatId='chat-56', pinned=False)
at(65200, 'notesChats', project='storefront')

# history
at(64000, 'historySaveDraft', project='storefront', message='Draft one')
at(64000, 'historySaveDraft', project='storefront', message={'text': 'Draft two'})
at(64000, 'historyToggleFavorite', id='hm-1'); at(64000, 'historyToggleFavorite', id='nope')
at(64000, 'historySetFolder', id='hm-2', folder='folder-1'); at(64000, 'historySetFolder', id='nope', folder='')
at(64000, 'historyCreateFolder', name=' Bugs '); at(64000, 'historyCreateFolder', name='checkout')
at(64000, 'historyCreateFolder', name=''); at(64000, 'historyCreateFolder', name='alpha')
at(64000, 'historyRenameFolder', id='folder-1', name=' Cart '); at(64000, 'historyRenameFolder', id='folder-1', name=' ')
at(64000, 'historyFolders')
at(64000, 'historyDeleteFolder', name='Bugs'); at(64000, 'historyDeleteFolder', id='folder-1')
at(64000, 'historyDelete', id='hm-3'); at(64000, 'historyAdd', project='storefront', text='Sent text')
at(64000, 'historyDelete', id='hm-3')
at(64000, 'historyDelete', id='hm-40', scope='all'); at(64000, 'historyToggleFavorite', id='hm-39', scope='project'); at(64000, 'historyQuery', favoritesOnly=True)
at(64000, 'historyRestore', message={'id': 'hm-3', 'text': 'Back again', 'images': {}, 'timestamp': 1790033400123, 'favorite': True, 'folder': 'folder-1', 'kind': 'draft', 'project': 'blog', 'at': 1790033400123, 'seq': 3})
at(64000, 'historyRestore', message={})
at(64000, 'historySaveDraft', project='blog', message='Saved again', draft='hm-3')
at(64000, 'historyAdd', project='blog', text='Sent at last', draft='hm-3')
at(64000, 'historyFolders')
at(64100, 'historyQuery', favoritesOnly=True); at(64100, 'historyQuery', folder='folder-1')
at(64100, 'historyQuery', project='blog')
at(64100, 'historyQuery', before={'at': 0, 'seq': 0})
at(64100, 'history', project='storefront', q='')

# composer / terminals lifecycle
at(65000, 'composerDraft', id='demo-storefront-claude', text='Hello')
at(65000, 'composerDraft', id='demo-storefront-1', text='')
# the tab menu: a fork is closed again so the ids below stay as they were
at(65050, 'titleTerminal', project='storefront', id='demo-storefront-claude')
at(65050, 'titleTerminal', project='storefront', id='demo-storefront-1')
at(65050, 'forkTerminal', project='storefront', id='demo-storefront-claude')
at(65050, 'forkTerminal', project='storefront', id='demo-storefront-1')
at(65050, 'forkTerminalCopy', project='storefront', id='demo-storefront-claude')
at(65060, 'closeTerminal', project='storefront', id='demo-storefront-3')
at(65100, 'newTerminal', project='storefront'); at(65100, 'newTerminal', project='nobody')
at(65100, 'renameTerminal', id='demo-storefront-3', label='Logs'); at(65100, 'pinTerminal', id='demo-storefront-3')
at(65100, 'reorderTerminals', project='storefront', order=['demo-storefront-claude', 'demo-storefront-3'])
at(65200, 'terminals', project='storefront')
# the tab menu's Claude Account: the Claude tab moves to Work under a new id, listed as
# moving; a signed-out account, an unknown tab and a shell move nothing. The moved tab
# is the one closed below, so its move is never listed done.
at(65210, 'switchTerminalAccount', project='storefront', id='demo-storefront-claude', account='work')
at(65220, 'switchTerminalAccount', project='storefront', id='demo-storefront-7', account='laptop')
at(65220, 'switchTerminalAccount', project='storefront', id='nope', account='work')
at(65220, 'switchTerminalAccount', project='storefront', id='demo-storefront-1', account='work')
at(65250, 'terminals', project='storefront')
# a Claude tab that stopped at the main login's weekly limit lists the stop, offering
# Work; its × puts the bar away, and an unknown tab gets only the ack.
at(65260, 'terminals', project='design-system')
# its ways on: continuing at the reset, set once and taken back, and Sonnet for the tab that
# ran out of Opus; a stop without that way refuses it
at(65262, 'continueAtReset', project='design-system', id='demo-design-system-claude')
at(65262, 'continueAtReset', project='design-system', id='demo-design-system-claude')
at(65264, 'queuedRemove', id='demo-continue-demo-design-system-claude')
at(65266, 'continueWithModel', project='design-system', id='demo-design-system-claude')
at(65268, 'continueWithModel', project='design-system', id='demo-design-system-claude-2')
at(65270, 'dismissLimitStop', project='design-system', id='demo-design-system-claude')
at(65270, 'dismissLimitStop', project='design-system', id='nope')
at(65280, 'terminals', project='design-system')
at(65300, 'closeTerminal', project='storefront', id='demo-storefront-claude')
at(65300, 'closeTerminal', project='storefront', id='demo-storefront-7')
at(65400, 'terminals', project='storefront')
at(65500, 'restartTerminal', project='storefront', id='demo-storefront-5')
at(65500, 'in', id='demo-storefront-5', d='exit\r')
at(65550, 'in', id='demo-storefront-5', d='ls\r'); at(65550, 'sub', id='demo-storefront-5')
at(65600, 'restartTerminal', project='storefront', id='demo-storefront-5')
at(65600, 'restartTerminal', project='storefront', id='nope')
at(65700, 'terminals', project='storefront')
at(66000, 'uploadChunk', id='demo-storefront-1', offset=1048576, b64='aGVsbG8=', reqId='u2')
at(66000, 'uploadDone', id='demo-storefront-1', uploadId='nope', reqId='u4')
at(66000, 'uploadAbort', uploadId='nope')
at(66000, 'upload', id='demo-storefront-1', mime='image/jpeg', reqId='u3')
at(66000, 'upload', id='demo-storefront-1', name='shot.png')
at(66500, 'apnsToken', token='x'); at(66500, 'ttsSpeak', reqId='s1', text='hi')
at(66500, 'liveActivity', on=True)
at(66500, 'answerAgent', project='storefront', terminalId='demo-storefront-1', key='claude_code_demo-storefront-1',
   ts=1792089000123, action='reply', text='Ship it', reqId='a1')
at(67100, 'sub', id='demo-storefront-1'); at(67200, 'unsub', id='demo-storefront-1')

# lifecycle 2
at(67500, 'stop', name='storefront')
at(66900, 'saveProfile', project='storefront', name='web-only', services=['web'])
at(68500, 'start', name='storefront', profile='web-only')
at(68500, 'start', name='blog', profile='nope')
at(68000, 'remove', name='storefront'); at(68000, 'remove', name='my-app')
at(68500, 'setClaudeAccount', project='mobile-app', choice={'kind': 'list', 'ids': ['personal', 'work']}, confirm=['personal'])
at(68500, 'setClaudeAccount', project='storefront-2', choice={'kind': 'main'})
at(68500, 'setClaudeAccount', project='blog', choice={'kind': 'pin', 'id': 'work'})
at(68500, 'setClaudeAccount', project='blog', choice={'kind': 'bogus'})
at(68500, 'setClaudeAccount', project='design-system', choice={'kind': 'list', 'ids': ['client', 'work']}, confirm=['client'], allow=['client', 'laptop'])
at(68800, 'claudeAccounts')
at(68900, 'setCodexAccount', project='blog', account='team')
at(68900, 'setCodexAccount', project='mobile-app', account='')
at(68900, 'setCodexAccount', project='storefront-2', account='')
at(68900, 'setCodexAccount', project='nope', account='team')
at(72500, 'setCodexAccount', project='storefront-2', account=None)
at(69000, 'gitCommit', project='storefront', files=['README.md'])
at(69000, 'gitPush', project='storefront'); at(69000, 'gitPull', project='storefront'); at(69000, 'gitFetch', project='storefront')
at(69000, 'gitDiscardAll', project='feature-x'); at(69000, 'gitCreatePr', project='storefront')
at(69500, 'gitRestoreDiscarded', project='feature-x', id='discard-1')
at(69500, 'gitRestoreDiscarded', project='nope', id='discard-1')
at(69000, 'gitAutoSwitchBase', project='storefront', base='main')
at(69000, 'gitCommit', project='nope', files=[])
at(71000, 'gitUnwatch', project='storefront'); at(71000, 'git', project='storefront')
at(71000, 'gitHistory', project='storefront', skip=0, limit=100)
# a branch for an issue, pushed, then its pull request
at(75000, 'gitCreateBranch', project='design-system', name='45-dark-mode', issue=45)
at(75500, 'git', project='design-system'); at(75600, 'gitPush', project='design-system')
at(77000, 'git', project='design-system'); at(77000, 'gitChecks', project='design-system')
at(77500, 'gitCreatePr', project='design-system', title='Dark mode')
at(79500, 'gitChecks', project='design-system'); at(79500, 'gitBranchPulls', project='design-system')
at(79500, 'gitChecks', project='storefront'); at(79500, 'gitBranchPulls', project='storefront')
at(71000, 'renameProject', project='storefront', name='Store'); at(71000, 'renameProject', project='blog', name='')
at(71200, 'setProjectAbout', project='storefront', about=' Checkout\nhttps://github.com/acme/storefront/pull/9 ')
at(71200, 'setProjectAbout', project='mobile-app', about='')
at(71200, 'linkIcon', url='https://acme.slack.com/archives/C05DSGN/p1733140012')
at(71500, 'projects')
# Each copy on its own ports: set from a copy, it's storefront's; the copies made
# before take slots in the order they were made, and a copy of a copy is storefront's
at(71300, 'setCopyPorts', project='feature-x', step=100)
at(71300, 'setCopyPorts', project='nope', step=100)
at(71300, 'setCopyPorts', project='blog', step=0)
at(71400, 'services', project='feature-x'); at(71400, 'serviceBody', project='feature-x', key='web')
at(71600, 'duplicate', name='feature-x', count=1, labels=['ports copy'])
at(73000, 'projects')
at(73100, 'setCopyPorts', project='storefront', step=None)
at(73100, 'setCopyPorts', project='storefront', step=None)
at(73200, 'projects')
at(73300, 'setCopyPorts', project='storefront', step=100)
# The scripts copies run: saved from a copy, they're storefront's
at(73400, 'copyScripts', project='storefront')
at(73400, 'setCopyScripts', project='feature-x', setup=' npm run db:create ', cleanup='npm run db:drop')
at(73400, 'copyScripts', project='storefront'); at(73400, 'allowCopyScripts', project='storefront')
at(73400, 'copyScripts', project='nope')
# What the blog is missing before it can start, and its fixes
at(74000, 'startCheck', project='storefront', profile=''); at(74000, 'startCheck', project='blog', profile='web')
at(74100, 'startFix', project='blog', profile='', id='env:.env'); at(74200, 'startFix', project='blog', profile='', id='packages:')
at(75000, 'startCheck', project='blog', profile=''); at(79000, 'startCheck', project='blog', profile='')

# coverage: every fixture text, more runs and git-auto paths
for chat in ['chat-56', 'chat-65']:
    at(2000, 'notesMessages', project='storefront', chatId=chat, limit=100)
at(2000, 'notesMessages', project='api-gateway', chatId='chat-70', limit=100)
at(2000, 'notesMessages', project='mobile-app', chatId='chat-75', limit=100)
at(2000, 'notesMessages', project='storefront', chatId='chat-1', limit=0, beforeId='note-55')
at(2000, 'notesMessages', project='storefront', chatId='chat-1', beforeId='nope')
for project, names in [('storefront', ['checkout-redesign', 'payments-module', 'cart-badge-bug']),
                       ('api-gateway', ['rate-limiting', 'graceful-shutdown']), ('mobile-app', ['startup-time'])]:
    for n in names:
        at(950, 'memorySession', project=project, name=n)
for path in ['package.json', 'app/checkout/page.tsx', 'lib/payments.ts', 'README.md']:
    at(300, 'fileChunk', project='storefront', path=path)
at(300, 'fileChunk', project='storefront', path='a/b/', offset=1000)
at(2300, 'historyQuery', before={'at': 1790033400123, 'seq': 4})
at(2100, 'stats', days=1)
at(6000, 'duplicate', name='storefront', count=1, labels=['work copy'], runMode='action', action='test')
at(6000, 'jobs')
at(9000, 'git', project='work-copy'); at(9000, 'terminals', project='work-copy')
at(9100, 'sub', id='demo-work-copy-2')
at(9100, 'sub', id='demo-work-copy-1'); at(9200, 'unsub', id='demo-work-copy-1')
at(9300, 'readConfig', project='work-copy', layer='repo')
# Discard all keeps a copy; Undo puts it back once, then it's gone
at(10000, 'gitDiscardAll', project='work-copy'); at(10500, 'git', project='work-copy')
at(10600, 'gitRestoreDiscarded', project='work-copy', id='discard-1')
at(11100, 'gitRestoreDiscarded', project='work-copy', id='discard-1'); at(11100, 'git', project='work-copy')
# Discard of one file keeps only that file's copy; one with no changes keeps none
at(11500, 'gitDiscardFiles', project='work-copy', paths=['lib/payments.ts']); at(12000, 'git', project='work-copy')
at(12000, 'gitDiscardFiles', project='work-copy', paths=['nope.ts']); at(12000, 'gitDiscardFiles', project='nope', paths=['a'])
at(12500, 'gitRestoreDiscarded', project='work-copy', id='discard-2'); at(13000, 'git', project='work-copy')
at(20000, 'gitAuto', project='work-copy', kind='commitPush', nonce='wc1')
at(24500, 'git', project='work-copy'); at(24500, 'gitAutoState', project='work-copy')
at(24600, 'gitAuto', project='work-copy', kind='pr', nonce='wc2')
at(30000, 'gitAutoState', project='work-copy')
# the pull request it opened: its checks run, then pass, and it merges
at(29500, 'gitChecks', project='work-copy'); at(44000, 'gitChecks', project='work-copy')
at(44200, 'gitMergePr', project='work-copy', number=42, method='squash', head='5d1f0a7', deleteBranch=True)
at(46000, 'gitChecks', project='work-copy')
# so the copy is offered to remove, and gone with it
at(44100, 'mergedCopies'); at(46000, 'mergedCopies', fresh='work-copy')
# until its .git breaks and nobody can say what is in it
at(46500, 'in', id='demo-work-copy-1', d='rm .git/HEAD\r')
at(46600, 'git', project='work-copy'); at(46600, 'mergedCopies')
at(27000, 'runJob', project='blog', jobId='weekly-deps')
at(30000, 'jobLiveOutput', project='blog', jobId='weekly-deps')
at(36000, 'runJob', project='storefront', jobId='hourly')
at(36000, 'runJob', project='', jobId='window')
at(36100, 'runJob', project='storefront', jobId='hourly')
at(45000, 'jobs'); at(45000, 'jobHistory', project='storefront', jobId='hourly')
at(45000, 'jobHistory', project='', jobId='window'); at(45000, 'jobHistory', project='blog', jobId='weekly-deps')
at(45000, 'jobConfig', project='', jobId='window'); at(45000, 'jobConfig', project='blog', jobId='daily2')
at(45100, 'sendJobFollowup', project='storefront', jobId='nightly-tests', at=0, message='why?')
at(52000, 'jobHistory', project='storefront', jobId='nightly-tests')
# one automation in two projects runs in both
at(53000, 'saveJob', id='shared', source='global', job={'label': 'Shared', 'projects': ['storefront', 'blog'], 'schedule': {'at': '09:00'}, 'run': {'prompt': 'Check', 'agent': 'claude'}})
at(53000, 'saveJob', id='alone', source='global', job={'label': 'Alone', 'projects': [], 'schedule': {'manual': True}, 'run': {'cmd': 'ls'}})
at(53100, 'runJob', project='storefront', jobId='shared'); at(53200, 'jobs')
at(63000, 'jobs'); at(63000, 'jobHistory', project='blog', jobId='shared'); at(63000, 'jobHistory', project='', jobId='alone')
# every automation paused until somebody resumes them, then for a while that runs out
at(63300, 'pauseJobs'); at(63400, 'jobs')
at(63500, 'resumeJobs'); at(63600, 'jobs')
at(63700, 'pauseJobs', until=1792089000 + 3600); at(63800, 'jobs')
at(63900, 'pauseJobs', until=1792089000 + 70); at(64000, 'jobs'); at(72000, 'jobs')
# one run left out, asked for twice, then put back
at(72100, 'skipJobRun', project='storefront', jobId='shared'); at(72200, 'jobs')
at(72300, 'skipJobRun', project='blog', jobId='shared', skip=True); at(72400, 'jobs')
at(72500, 'skipJobRun', project='blog', jobId='shared', skip=False); at(72600, 'jobs')
at(72700, 'mailPreview', project='blog', jobId='shared')
at(73000, 'limits')

at(66000, 'uploadBegin', id='demo-storefront-1', name='clip.mov', size=5, reqId='u1')
at(66000, 'uploadBegin', id='demo-storefront-1')
at(48500, 'gitCheckout', project='storefront', branch='release', remote='origin')
at(48600, 'gitBranches', project='storefront')
at(48600, 'git', project='storefront')
# a close that waits for the agent
at(44150, 'closeTerminal', project='storefront', id='demo-storefront-claude', whenDone=True)
at(44160, 'keepTerminal', project='storefront', id='demo-storefront-claude')
at(44160, 'keepTerminal', project='storefront', id='nope')
at(44160, 'revealTerminal', project='storefront', id='demo-storefront-claude')
at(44170, 'closeOtherTerminals', project='storefront', id='nope', whenDone=True)
at(79500, 'closeOtherTerminals', project='storefront', id='nope')
at(79500, 'closeOtherTerminals', project='storefront', id='demo-storefront-1')
at(79600, 'terminals', project='storefront')
at(79700, 'moveTerminal', project='storefront', id='demo-storefront-1', to='blog')
at(79700, 'moveTerminal', project='storefront', id='nope', to='blog')
at(2150, 'weeklyRecap', week='last'); at(2150, 'weeklyRecap', week='this', fresh=True)
at(2150, 'weeklyRecap')
at(2150, 'weeklyRecap', week='last', period='month')
at(2150, 'weeklyRecap', week='this', period='month', fresh=True)
# limit reminders
at(2300, 'limitReminders')
at(2400, 'setLimitReminder', limit='codex', window='weekly', resetsAt=1792300000, name='Codex')
at(2600, 'setLimitReminder', limit='claude:work', window='fiveHour', resetsAt=1792100000, name='Work')
at(2800, 'setLimitReminder', limit='codex', window='weekly', resetsAt=1792400000, name='Codex')
at(3000, 'clearLimitReminder', limit='claude:work', window='fiveHour')
at(3200, 'clearLimitReminder', limit='nope', window='weekly')
# read it now
at(3250, 'readUsage', account='work')
# keep awake
at(3300, 'keepAwake')
at(3400, 'keepAwakeSet', mode='timed', minutes=90)
at(3450, 'keepAwakeSet', mode='extend', minutes=30)
at(3450, 'keepAwakeSet', mode='extend')
at(3655, 'keepAwakeSet', mode='extend', minutes=5999)
at(3500, 'keepAwake')
at(3600, 'keepAwakeSet', mode='timed')
at(3700, 'keepAwakeSet', mode='forever')
at(3800, 'keepAwakeSet', mode='always')
at(3850, 'keepAwakeSet', mode='extend', minutes=60)
at(3900, 'keepAwakeSet', mode='off')
at(4000, 'keepAwakeSet', mode='agents')
# lock or sleep
at(4100, 'power')
at(4150, 'lockScreen')
at(4200, 'sleepWhenIdle', on=True)
at(4250, 'sleepWhenIdle', on=False)
at(4300, 'sleepWhenIdle')
at(4350, 'sleepNow')
at(4400, 'power')
# the disk
at(4420, 'disk')
at(4430, 'diskClean')
at(4440, 'diskClean')
at(6200, 'disk')
at(9500, 'disk')
at(9600, 'diskClean')
# stop agent sign-ins
at(4450, 'stopSignins')
# seen and archived agents
at(74000, 'status', project='mobile-app'); at(74000, 'status', project='design-system')
at(74000, 'terminals', project='mobile-app'); at(74000, 'terminals', project='design-system')
at(74050, 'sub', id='demo-mobile-app-claude'); at(74080, 'unsub', id='demo-mobile-app-claude')
at(74100, 'markStatusUnread', project='mobile-app', keys=['codex_demo-mobile-app-codex', 'nope'])
at(74100, 'markStatusUnread', project='mobile-app', keys=['nope'])
at(74100, 'markStatusUnread', project='nope', keys=['codex_demo-mobile-app-codex'])
at(74100, 'markStatusUnread', project='mobile-app', keys='claude_code_demo-mobile-app-claude')
at(74200, 'status', project='mobile-app')
at(74300, 'markStatusSeen', project='mobile-app', keys=['codex_demo-mobile-app-codex', 'nope'])
at(74300, 'markStatusSeen', project='mobile-app', keys=['codex_demo-mobile-app-codex'])
at(74300, 'markStatusSeen', project='mobile-app', keys='codex_demo-mobile-app-codex')
at(74400, 'status', project='mobile-app')
at(74500, 'markStatusUnread', project='design-system', keys=['claude_code_demo-design-system-claude'])
at(74600, 'clearStatus', project='design-system', paneId='demo-design-system-claude', value='Done')
at(74600, 'clearStatus', project='design-system', paneId='demo-design-system-claude', value='Error')
at(74600, 'clearStatus', project='design-system', paneId='demo-design-system-claude', value='Error')
at(74700, 'status', project='design-system')
at(74800, 'archiveStatus', project='mobile-app', keys=['claude_code_demo-mobile-app-claude'])
at(74800, 'archiveStatus', project='mobile-app', keys=['nope'])
at(74800, 'archiveStatus', project='nope', keys=['claude_code_demo-mobile-app-claude'])
at(74900, 'status', project='mobile-app')
at(75000, 'markStatusUnread', project='mobile-app',
   keys=['codex_demo-mobile-app-codex', 'claude_code_demo-mobile-app-claude'])
at(75100, 'archiveStatus', project='mobile-app', keys=['codex_demo-mobile-app-codex'])
at(75200, 'closeTerminal', project='mobile-app', id='demo-mobile-app-claude')
at(75200, 'closeTerminal', project='design-system', id='demo-design-system-claude')
at(75300, 'projects'); at(75300, 'terminals', project='mobile-app')
# lpm skills
def cmd(scope, folder, name, description='', body='Do it.'):
    return {'scope': scope, 'folder': folder, 'name': name, 'description': description, 'body': body}
def ref(scope, folder, name):
    return {'scope': scope, 'folder': folder, 'name': name}
at(76000, 'lpmCommands', project='storefront', reqId='c1'); at(76000, 'lpmCommands', project='', reqId=2)
at(76000, 'lpmCommands', project='nope'); at(76000, 'lpmCommands', project='blog', reqId=None)
at(76000, 'slash', id='demo-storefront-claude', project='storefront')
at(76100, 'lpmCommandExpand', project='storefront', name='fix-ticket', args='', reqId='e1')
at(76100, 'lpmCommandExpand', project='storefront', name='fix-ticket', args='  LPM-12  now please ', reqId='e2')
at(76100, 'lpmCommandExpand', project='storefront', name='/EXPLAIN', args='parseConfig', reqId='e3')
at(76100, 'lpmCommandExpand', project='storefront', name='commit-parts', args='only the docs', reqId='e4')
at(76100, 'lpmCommandExpand', project='storefront', name='nope', args='', reqId='e5')
at(76100, 'lpmCommandExpand', project='', name='fix-ticket', args='x', reqId='e6')
at(76100, 'lpmCommandExpand', project='', name='explain', args='', reqId='e7')
at(76100, 'lpmCommandExpand', project='blog', name='fix-ticket', args='T-1', reqId='e8')
at(76200, 'lpmCommandSave', project='storefront', reqId='s1',
   command=cmd('project', None, 'ship-it', ' Ships it ', '  Ship {{what}} for {{project}} on {{ branch }} {{who}}  '),
   previous=None)
at(76200, 'lpmCommandSave', project='storefront', reqId='s2', command=cmd('project', 'Bugs', 'ship-it'), previous=None)
at(76200, 'lpmCommandSave', project='storefront', reqId='s3', command=cmd('project', None, '-bad'), previous=None)
at(76200, 'lpmCommandSave', project='storefront', reqId='s4', command=cmd('project', None, 'empty', body='  \n '))
at(76200, 'lpmCommandSave', project='storefront', reqId='s5', command=cmd('project', ' .hidden ', 'dotted'))
at(76200, 'lpmCommandSave', project='', reqId='s6', command=cmd('project', None, 'outside'), previous=None)
at(76200, 'lpmCommandSave', project='storefront', reqId='s7', command=cmd('global', 'git', 'tidy', 'Tidy'), previous=None)
at(76200, 'lpmCommandSave', project='storefront', reqId='s8', command=cmd('global', 'Release', 'review-changes'))
at(76300, 'lpmCommandSave', project='storefront', reqId='s9',
   command=cmd('global', 'Ops', 'ship', 'Moved', 'Ship it now'), previous=ref('project', None, 'ship-it'))
at(76300, 'lpmCommandSave', project='storefront', reqId='s10',
   command=cmd('project', 'Review', 'review-changes', 'Renamed nothing', 'New body'),
   previous=ref('project', 'Review', 'review-changes'))
at(76300, 'lpmCommandSave', project='storefront', reqId='k1',
   command={**cmd('project', None, 'private-notes'), 'keepOutOfGit': True}, previous=None)
at(76300, 'lpmCommandSave', project='storefront', reqId='k2',
   command=cmd('project', None, 'private-notes', 'Still kept out'), previous=ref('project', None, 'private-notes'))
at(76300, 'lpmCommandSave', project='storefront', reqId='k3',
   command={**cmd('project', 'Review', 'review-changes', 'Renamed nothing', 'New body'), 'keepOutOfGit': True},
   previous=ref('project', 'Review', 'review-changes'))
at(76300, 'lpmCommandSave', project='storefront', reqId='k4',
   command={**cmd('global', None, 'private-notes', 'Global now'), 'keepOutOfGit': True},
   previous=ref('project', None, 'private-notes'))
at(76400, 'lpmCommandFolder', project='storefront', reqId='f1', op='create', scope='project', name=' Drafts ')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f2', op='create', scope='project', name='drafts')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f3', op='create', scope='global', name='a:b')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f4', op='create', scope='global', name='  ')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f5', op='rename', scope='project', name='Bugs', newName='Fixes')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f6', op='rename', scope='project', name='Fixes', newName='DRAFTS')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f7', op='rename', scope='project', name='Gone', newName='Here')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f8', op='rename', scope='project', name='Drafts', newName='drafts')
at(76400, 'lpmCommandFolder', project='storefront', reqId='f9', op='rename', scope='project', name='Same', newName='Same')
at(76500, 'lpmCommandSave', project='storefront', reqId='s11', command=cmd('project', None, 'fix-ticket'))
at(76500, 'lpmCommandFolder', project='storefront', reqId='f10', op='delete', scope='project', name='fixes')
at(76500, 'lpmCommandFolder', project='storefront', reqId='f11', op='delete', scope='project', name='drafts')
at(76500, 'lpmCommandFolder', project='storefront', reqId='f12', op='delete', scope='project', name='never')
at(76500, 'lpmCommandFolder', project='storefront', reqId='f13', op='explode', scope='project', name='Review')
at(76600, 'lpmCommandDelete', project='storefront', reqId='d1', target=ref('project', 'Fixes', 'fix-ticket'))
at(76600, 'lpmCommandFolder', project='storefront', reqId='f14', op='delete', scope='project', name='Fixes')
at(76600, 'lpmCommandDelete', project='storefront', reqId='d2', target=ref('global', None, 'gone'))
at(76600, 'lpmCommandDelete', project='', reqId='d3', target=ref('project', None, 'x'))
at(76620, 'lpmCommandFolder', project='storefront', reqId='n1', op='create', scope='global', name=' Work / Reviews /')
at(76620, 'lpmCommandFolder', project='storefront', reqId='n2', op='create', scope='global', name='work/reviews')
at(76620, 'lpmCommandFolder', project='storefront', reqId='n3', op='create', scope='global', name='WORK/Deep/.hidden')
at(76620, 'lpmCommandSave', project='storefront', reqId='n4', command=cmd('global', 'WORK/reviews/Deep', 'nested-one'), previous=None)
at(76620, 'lpmCommandSave', project='storefront', reqId='n5', command=cmd('global', 'Work', 'nested-two'), previous=None)
at(76640, 'lpmCommandFolder', project='storefront', reqId='n6', op='rename', scope='global', name='Work', newName='Work/Reviews/Work')
at(76640, 'lpmCommandFolder', project='storefront', reqId='n7', op='rename', scope='global', name='Work', newName='Job')
at(76640, 'lpmCommandFolder', project='storefront', reqId='n8', op='delete', scope='global', name='Job/Reviews')
at(76640, 'lpmCommandFolder', project='storefront', reqId='n9', op='delete', scope='global', name='Job')
at(76640, 'lpmCommandDelete', project='storefront', reqId='n10', target=ref('global', 'Deep', 'nested-one'))
at(76640, 'lpmCommandDelete', project='storefront', reqId='n11', target=ref('global', None, 'nested-two'))
at(76640, 'lpmCommandFolder', project='storefront', reqId='n12', op='delete', scope='global', name='Deep')
at(76700, 'lpmCommandExpand', project='storefront', name='fix-ticket', args='LPM-7', reqId='e9')
at(76700, 'lpmCommandExpand', project='storefront', name='review-changes', args='', reqId='e10')
at(76700, 'lpmCommandExpand', project='storefront-2', name='ship', args='', reqId='e11')
at(76700, 'lpmCommandSave', project='storefront', reqId='s20', previous=None,
   command=cmd('project', 'Review', 'kit', body='Read {{dir}}/GUIDE.md about {{what}}'))
at(76700, 'lpmCommandSave', project='storefront', reqId='s21', previous=None,
   command=cmd('global', None, 'kit-all', body='Read {{dir}}/GUIDE.md'))
at(76700, 'lpmCommandOtherFolder', project='storefront', reqId='o1', scope='project', name='deploy-preview', folder='Review')
at(76700, 'lpmCommandOtherFolder', project='storefront', reqId='o2', scope='project', name='nope', folder=None)
at(76700, 'lpmCommandOtherFolder', project='storefront', reqId='o3', scope='global', name='find-docs', folder='Docs')
at(76700, 'lpmCommandOtherFolder', project='storefront', reqId='o7', scope='project', name='db-migrate', folder=None, root=True)
at(76700, 'lpmCommandOtherFolder', project='storefront', reqId='o8', scope='project', name='db-migrate', folder='Review', root=True)
at(76700, 'lpmCommandOtherFolder', project='storefront', reqId='o9', scope='project', name='db-migrate', folder=None)
at(76700, 'lpmCommandConvert', project='storefront', reqId='o4', scope='project', name='deploy-preview', toLpm=True)
at(76700, 'lpmCommandConvert', project='storefront', reqId='o5', scope='project', name='deploy-preview', toLpm=False)
at(76700, 'lpmCommandConvert', project='storefront', reqId='o6', scope='project', name='nope', toLpm=True)
at(76700, 'lpmCommandExpand', project='storefront', name='kit', args='a demo', reqId='e12')
at(76700, 'lpmCommandExpand', project='storefront', name='kit-all', args='', reqId='e13')
at(76700, 'lpmCommandExpand', project='', name='kit-all', args='', reqId='e14')
at(76700, 'lpmCommandDelete', project='storefront', reqId='d4', target=ref('project', 'Review', 'kit'))
at(76700, 'lpmCommandDelete', project='storefront', reqId='d5', target=ref('global', None, 'kit-all'))
# the global list's other skills: shared, and updated from their source
at(76750, 'lpmSkillUpdates', project='storefront', reqId='u1')
at(76750, 'lpmSkillUpdates', project='', force=True, reqId='u2')
at(76750, 'lpmSkillShare', project='storefront', reqId='h1', name='find-docs', shared=True)
at(76750, 'lpmSkillShare', project='storefront', reqId='h2', name='nope', shared=True)
at(76750, 'lpmSkillShare', project='', reqId='h3', name='nope', shared=False)
at(76750, 'lpmSkillShare', project='storefront', reqId='h4', name='playwright-cli', shared=False)
# what its newer version changes, before and after taking it
at(76755, 'lpmSkillChanges', project='storefront', reqId='c1', name='find-docs')
at(76755, 'lpmSkillChanges', project='', reqId='c2', name='playwright-cli')
at(76755, 'lpmSkillChanges', project='storefront', reqId='c3', name='nope')
at(76765, 'lpmSkillChanges', project='storefront', reqId='c4', name='find-docs')
at(76760, 'lpmSkillUpdate', project='storefront', reqId='p1', names=['find-docs', 'playwright-cli', 'find-docs', 'nope'])
at(76760, 'lpmSkillUpdate', project='storefront', reqId='p2', names=[])
at(76770, 'lpmSkillUpdates', project='storefront', reqId='u3')
at(76800, 'lpmCommands', project='storefront', reqId='c3'); at(76800, 'lpmCommands', project='api-gateway', reqId='c4')
at(76800, 'slash', id='demo-storefront-claude', project='storefront')
at(76800, 'slash', id='demo-storefront-1', project='storefront')
at(76800, 'terminals', project='mobile-app')
at(76900, 'slash', id='demo-mobile-app-codex', project='mobile-app')
# the review's extras: secrets, the branch's own changes, the pull request's review, issues, a check's log
for p in ['storefront', 'api-gateway', 'blog', 'nope']:
    at(600, 'gitScanSecrets', project=p, files=['lib/payments.ts'])
    at(600, 'gitBranchFiles', project=p)
    at(600, 'gitPrDiscussion', project=p)
    at(600, 'gitFileParts', project=p, path='components/CheckoutForm.tsx', reqId='parts-' + p)
at(600, 'gitFileParts', project='storefront', path='lib/payments.ts', reqId='parts-new')
# the last turn's changes, and one of its diffs
for p in ['storefront', 'blog', 'nope']:
    at(600, 'gitTurnFiles', project=p)
at(700, 'gitTurnDiffs', project='storefront', base='a' * 40, head='b' * 40, paths=['lib/payments.ts', 'nope.ts'])
# a service's secrets: where each is kept, one checked, one kept, and 1Password's lists
STRIPE = 'op://Dev/Stripe/secret key'
at(600, 'envSecrets', project='storefront', values=['3000', STRIPE, 'keychain://storefront/DATABASE_URL', 'keychain://storefront/NOPE'], ask=False, reqId='env-look')
at(700, 'envSecrets', project='storefront', values=[STRIPE], ask=True, reqId='env-ask')
at(800, 'envSecretSave', project='storefront', reference='keychain://storefront/NOPE', secret='s3cret', reqId='env-save')
at(900, 'envSecrets', project='storefront', values=['keychain://storefront/NOPE'], ask=False, reqId='env-kept')
at(600, 'onePasswordItems', project='storefront', reqId='op-items')
at(700, 'onePasswordFields', project='storefront', item='Stripe', vault='Dev', reqId='op-fields')
for p in ['storefront', 'blog']:
    at(600, 'gitIssues', project=p)
for n in [45, 38, 9]:
    at(600, 'gitIssue', project='storefront', number=n, reqId='issue-%d' % n)
at(600, 'gitIssue', project='blog', number=45, reqId='issue-blog')
at(600, 'gitBranchDiffs', project='storefront', paths=['components/CheckoutForm.tsx', 'nope.ts'])
at(600, 'gitBranchDiffs', project='blog', paths=['README.md'])
at(600, 'gitCheckLog', project='storefront', url='https://github.com/example/storefront/actions/runs/7001/job/1')
at(600, 'gitCheckLog', project='storefront', url='https://github.com/example/storefront/actions/runs/7001/job/2')
at(600, 'gitCheckLog', project='storefront', url='')
at(9600, 'gitPrDiscussion', project='storefront')
# the review comments still open on storefront's pull request: a reply, the ones refused,
# one resolved, and the list again
at(600, 'gitReviewThreads', project='storefront', number=42)
at(600, 'gitReviewThreads', project='storefront', number=7)
at(600, 'gitReviewThreads', project='blog', number=42)
at(610, 'gitReviewReply', project='storefront', number=42, thread='r4201',
   body='  Done: the button waits for the intent now.\nTry it again?  ')
at(610, 'gitReviewReply', project='storefront', number=42, thread='r4201', body='   ')
at(610, 'gitReviewReply', project='storefront', number=42, thread='nope', body='Hi')
at(620, 'gitReviewResolve', project='storefront', number=42, thread='r4202')
at(620, 'gitReviewResolve', project='storefront', number=42, thread='r4202')
at(620, 'gitReviewResolve', project='blog', number=42, thread='r4201')
at(700, 'gitReviewThreads', project='storefront', number=42)
# pull requests waiting on your review: listed, one opened with its files, reviews refused
# and sent, the list again; and on storefront's own #42, reviewers and Update Branch twice
for p in ['storefront', 'blog']:
    at(700, 'prReviewRequests', project=p)
for n in [418, 423, 421, 7]:
    at(700, 'prReview', project='storefront', number=n)
    at(700, 'prFiles', project='storefront', number=n)
at(700, 'prReview', project='blog', number=418)
at(710, 'prSubmitReview', project='storefront', number=418, verdict='changes', body='  ', commit='', notes=[])
at(710, 'prSubmitReview', project='storefront', number=418, verdict='comment', body='', commit='', notes=[])
at(720, 'prSubmitReview', project='storefront', number=418, verdict='approve', body='Looks good.',
   commit='9f2c41d7e8a3b6c5d4e1f0a9b8c7d6e5f4a3b2c1',
   notes=[{'path': 'lib/webhooks/retry.ts', 'line': 6, 'side': 'RIGHT', 'body': 'Cap the jitter?'}])
at(730, 'prSubmitReview', project='storefront', number=7, verdict='approve', body='', commit='', notes=[])
at(740, 'prReviewRequests', project='storefront')
at(740, 'prReviewers', project='storefront', number=42)
at(740, 'prReviewers', project='storefront', number=418)
at(750, 'prSetReviewers', project='storefront', number=42, add=['dana', 'priya', 'dana'], remove=['samlee'])
at(750, 'prSetReviewers', project='blog', number=42, add=['dana'], remove=[])
at(760, 'prReviewers', project='storefront', number=42)
at(760, 'prUpdateBranch', project='storefront', number=42)
at(3000, 'prUpdateBranch', project='storefront', number=42)
at(3000, 'prUpdateBranch', project='storefront', number=418)
# Keep fixing until green: two rounds, then green; and one stopped part-way
at(20000, 'ciFixLoop', project='blog', on=True, agent='Claude Code')
at(49000, 'gitChecks', project='blog')
at(40000, 'ciFixLoop', project='api-gateway', on=True, agent='Codex')
at(43000, 'ciFixLoop', project='api-gateway', on=False)
at(43500, 'gitChecks', project='api-gateway'); at(43500, 'ciFixLoop', project='nope', on=False)
# agents a new tab can start, past sessions, resuming one, and the file browser
at(77000, 'agentOptions')
at(77000, 'agentSessions', project='storefront', search='', limit=40)
at(77000, 'agentSessions', project='storefront', search='CHECKOUT', limit=1)
at(77000, 'agentSessions', project='api-gateway'); at(77000, 'agentSessions', project='blog')
for d in ['', 'app', 'components/', 'node_modules', 'nope', '/Users/demo', '/Users/demo/dev', '/Users/demo/dev/api-gateway', '/Users/demo/dev/api-gateway/go.mod', '/etc']:
    at(77000, 'listDir', project='storefront', dir=d)
at(77000, 'listDir', project='blog', dir='')
for p in ['/Users/demo/dev/storefront/package.json', '~/dev/storefront/components', './app', '.', '/Users/demo/dev/storefront',
          './app/../package.json', '../storefront/components/', '/etc/hosts', '/Users/demo/dev/storefront2', '/api', '../../../../..',
          '~/', '../', '../api-gateway/', '~/dev/api-gateway/go.mod', '~/dev/api-gateway/nope']:
    at(77000, 'locatePath', project='storefront', path=p)
at(77000, 'locatePath', project='nope', path='/x'); at(77000, 'locatePath', project='storefront')
at(77100, 'newTerminal', project='storefront', agent='claude', model='opus', effort='high', prompt='Fix the tax rounding\nThen run the tests')
at(77100, 'newTerminal', project='storefront', agent='codex', model='', effort='', prompt='')
at(77100, 'newTerminal', project='storefront', agent='claude', account='work')
at(77100, 'newTerminal', project='storefront', agent='nope')
at(77100, 'runAction', project='storefront', action='fix-tests', prompt='Fix the failing checks')
at(77100, 'runAction', project='storefront', action='fix-tests', prompt='')
at(77100, 'runAction', project='storefront', action='fix-tests', agent='claude', account='personal')
at(77200, 'resumeSession', project='storefront', provider='codex', sessionId='019a6c2e-zustand',
   title='Migrate cart store to Zustand')
at(77300, 'agentSessions', project='storefront', search='zustand', limit=40)
for q in ['coupon', 'FETCH', 'c', 'nothing says this']:
    at(77300, 'chatSearch', project='storefront', query=q)
at(77300, 'chatSearch', project='api-gateway', query='retry'); at(77300, 'chatSearch', project='blog', query='coupon')
at(77300, 'terminals', project='storefront')
# saving an edit: taken while the file is as opened, refused once it changed
notes = '# notes.md\n\nNotes for the blog project.\n'
base = hashlib.sha256(notes.encode()).hexdigest()
at(77400, 'writeFile', project='blog', path='docs/notes.md', content='# Notes\n', base=base, reqId='w1')
at(77500, 'writeFile', project='blog', path='docs/notes.md', content='# Again\n', base=base, reqId='w2')
at(77600, 'fileChunk', project='blog', path='docs/notes.md')
# a merge that stopped on conflicts: a side taken, AI stopped and set on the rest, committed
at(81000, 'git', project='mobile-app'); at(81000, 'gitMergeAbort', project='blog')
at(81100, 'gitConflictTake', project='mobile-app', path='package.json', side='theirs')
at(81500, 'gitConflictTake', project='mobile-app', path='package.json', side='ours')
at(81500, 'gitConflictResolved', project='mobile-app', path='src/theme/colors.ts')
at(81500, 'gitMergeContinue', project='mobile-app'); at(81500, 'gitMergeStop', project='mobile-app')
at(81500, 'gitCommit', project='mobile-app', message='x', files=['src/theme/colors.ts'])
at(82500, 'gitMergeResolve', project='mobile-app')
at(83000, 'gitMergeResolve', project='mobile-app'); at(83000, 'gitMergeAbort', project='mobile-app')
at(83500, 'git', project='mobile-app')
at(86500, 'gitMergeStop', project='mobile-app'); at(91000, 'git', project='mobile-app')
at(91500, 'gitMergeResolve', project='mobile-app'); at(97000, 'git', project='mobile-app')
at(97500, 'gitMergeContinue', project='mobile-app'); at(98500, 'git', project='mobile-app')
at(98500, 'gitMergeAbort', project='mobile-app')
# Talk: a sentence sorted into a plan with no AI, then plans run or refused
at(92000, 'talkPlan', reqId='tp1', text='  Fix the cart badge in a separate duplicate in Storefront  ')
at(92000, 'talkPlan', reqId='tp2', text='tidy the README in a worktree with codex')
at(92000, 'talkPlan', reqId='tp3', text='ask Gemini to review the blog and api-gateway changes')
at(92000, 'talkPlan', reqId='tp4', text='COPY it and run the tests')
at(92000, 'talkPlan', reqId='tp5', text='   '); at(92000, 'talkPlan', reqId=6)
at(92000, 'talkPlan', reqId='tp7', text='Delete the blog duplicate')
at(93500, 'talkRun', reqId='tr1', plan={'project': 'blog', 'where': 'copy', 'agent': 'claude',
                                        'prompt': ' Fix the cart badge\nThen run the tests ', 'label': 'talk'})
at(93500, 'talkRun', reqId='tr2', plan={'project': 'api-gateway', 'where': 'worktree', 'agent': 'codex',
                                        'prompt': 'Tidy the README', 'label': ''})
at(93500, 'talkRun', reqId='tr3', plan={'project': 'storefront', 'where': 'here', 'agent': 'gemini',
                                        'prompt': 'Review my changes', 'label': ''})
at(93500, 'talkRun', reqId='tr4', plan={'project': 'nope', 'where': 'copy', 'agent': 'claude', 'prompt': 'x',
                                        'label': 'talk'})
at(93500, 'talkRun', reqId='tr5', plan={'project': 'blog', 'where': 'here', 'agent': 'claude', 'prompt': '  ',
                                        'label': ''})
at(93500, 'talkRun', reqId='tr6', plan={'project': 'blog', 'where': 'here', 'agent': 'nope', 'prompt': 'x',
                                        'label': ''})
at(93500, 'talkRun', reqId=7)
# copies under a label already taken land as talk-2 and talk-3, and a sentence can name a copy
at(94500, 'talkRun', reqId='tr8', plan={'project': 'blog', 'where': 'copy', 'agent': 'opencode',
                                        'prompt': 'Again', 'label': ' talk '})
at(94500, 'talkRun', reqId='tr9', plan={'project': 'talk', 'where': 'worktree', 'agent': 'claude',
                                        'prompt': 'And again', 'label': 'talk'})
at(95500, 'projects'); at(95500, 'sidebar'); at(95500, 'terminals', project='talk')
at(95500, 'terminals', project='talk-2'); at(95500, 'terminals', project='talk-3')
at(95500, 'terminals', project='api-gateway-2')
# Talk kinds: services and actions, a message for an open tab, and a new agent later
at(96000, 'talkPlan', reqId='tp10', text='stop worker in storefront', can=['send', 'steps', 'when'])
at(96000, 'talkPlan', reqId='tp11', text='run Test in api-gateway')
at(96000, 'talkPlan', reqId='tp12', text="tell the storefront agent to add tests when it's done")
at(96000, 'talkPlan', reqId='tp13', text='update the deps in blog tonight')
at(96000, 'talkPlan', reqId='tp14', text='bump node in blog every weekday')
at(97500, 'talkRun', reqId='tr10', plan={'kind': 'steps', 'where': 'here', 'steps': [
    {'do': 'stop', 'project': 'storefront', 'services': ['worker'], 'action': '', 'label': ''}]})
at(97500, 'talkRun', reqId='tr11', plan={'kind': 'send', 'project': 'storefront', 'where': 'here', 'agent': 'claude',
                                         'prompt': 'Add tests', 'tab': 'demo-storefront-2', 'when': 'done'})
at(97500, 'talkRun', reqId='tr12', plan={'kind': 'send', 'where': 'here', 'tab': 'nope', 'prompt': 'x'})
at(97500, 'talkRun', reqId='tr13', plan={'kind': 'steps', 'where': 'here', 'steps': []})
at(97500, 'talkRun', reqId='tr14', plan={'kind': 'agent', 'project': 'blog', 'where': 'copy', 'agent': 'claude',
                                         'prompt': 'Update deps', 'label': 'deps', 'when': 'at',
                                         'at': 1792200000000, 'repeat': 'weekdays'})
at(99500, 'terminals', project='storefront')
at(95500, 'terminals', project='storefront'); at(95500, 'git', project='talk')
at(95500, 'talkPlan', reqId='tp8', text='look at talk-2 here')
# Talk for a phone that names plans of several, answers and models: questions answered,
# a sentence of several, "here" as the project on screen, and changes said to the plan shown
TALK_CAN = ['send', 'steps', 'when', 'parts', 'answer', 'model']
TALK_AGENT = {'kind': 'agent', 'project': 'storefront', 'where': 'here', 'agent': 'claude', 'prompt': 'Fix the badge',
              'label': '', 'tab': '', 'when': 'now', 'at': 0, 'repeat': '', 'steps': [], 'model': 'opus',
              'effort': 'high'}
TALK_STEPS = {'kind': 'steps', 'project': '', 'where': 'here', 'agent': '', 'prompt': '', 'label': '', 'tab': '',
              'when': 'now', 'at': 0, 'repeat': '', 'steps': [
                  {'do': 'restart', 'project': 'storefront', 'services': [], 'action': '', 'label': ''}]}
at(96100, 'talkPlan', reqId='tq1', text="what's running?", can=TALK_CAN, focus={'project': '', 'tab': ''})
at(96100, 'talkPlan', reqId='tq2', text='Is the Claude agent done', can=TALK_CAN)
at(96100, 'talkPlan', reqId='tq3', text='which services are up', can=TALK_CAN)
at(96100, 'talkPlan', reqId='tq4', text="what's running?", can=['send', 'steps', 'when'])
at(96100, 'talkPlan', reqId='tq5', text='restart storefront, then fix the flaky test with codex and then stop worker '
                                        'in storefront', can=TALK_CAN)
at(96100, 'talkPlan', reqId='tq6', text='restart storefront then delete the blog', can=TALK_CAN)
at(96100, 'talkPlan', reqId='tq7', text='a then b then c then d then e', can=TALK_CAN)
at(96100, 'talkPlan', reqId='tq8', text='then', can=TALK_CAN)
at(96100, 'talkPlan', reqId='tq9', text='fix the typos here', can=TALK_CAN, focus={'project': 'blog', 'tab': ''})
at(96100, 'talkPlan', reqId='tq10', text='tidy this project', can=TALK_CAN, focus={'project': 'nope', 'tab': ''})
at(96100, 'talkPlan', reqId='tq11', text='use Codex in a worktree', can=TALK_CAN, current=TALK_AGENT)
at(96100, 'talkPlan', reqId='tq12', text='make it faster', can=TALK_CAN, current=TALK_AGENT)
at(96100, 'talkPlan', reqId='tq13', text='do it here with claude code', can=TALK_CAN,
   current={**TALK_STEPS, 'kind': 'parts', 'steps': [], 'parts': [
       TALK_STEPS, {**TALK_AGENT, 'where': 'copy', 'label': 'badge', 'agent': 'gemini'}]})
at(96100, 'talkPlan', reqId='tq14', text='in a duplicate', can=TALK_CAN, current=TALK_STEPS)
at(97600, 'talkRun', reqId='tr15', plan={**TALK_STEPS, 'kind': 'parts', 'steps': [], 'parts': [
    TALK_STEPS, {**TALK_AGENT, 'project': 'nope'}]})
at(97600, 'talkRun', reqId='tr16', plan={**TALK_STEPS, 'kind': 'parts', 'steps': [], 'parts': [
    {**TALK_AGENT, 'kind': 'send', 'tab': 'demo-storefront-2', 'when': 'at', 'at': 1792200000000},
    {**TALK_AGENT, 'project': 'blog', 'when': 'at', 'at': 1792200000000, 'repeat': 'daily'}]})
# Tell me when it finishes: a whole run, turned off and on again, then a background
# action, one stopped from here, and what's over already
at(10000, 'in', id='demo-storefront-1', d='npm test\r')
at(10100, 'tellWhen', project='storefront', terminal='demo-storefront-1', run='demo-2')
at(10500, 'tellWhenCancel', terminal='demo-storefront-1'); at(10500, 'tellWhenCancel')
at(11000, 'tellWhen', project='storefront', terminal='demo-storefront-1', run='demo-2')
at(31000, 'tellWhen', project='storefront', terminal='demo-storefront-1', run='demo-2')
at(31000, 'tellWhen', project='storefront', terminal='demo-storefront-1', run='demo-99')
at(31000, 'tellWhen', project='storefront', runId='nope', label='Release')
at(100050, 'tellWhen', project='api-gateway', runId='run-ra', label='🚀 Release')
at(100750, 'runActionBackground', project='api-gateway', action='release', inputValues={}, runId='run-tw')
at(100800, 'tellWhen', project='api-gateway', runId='run-tw')
at(101200, 'cancelActionBackground', runId='run-tw')
at(101500, 'tellWhen', project='api-gateway', runId='run-tw')
# Run after: what an action can wait for (CI, agents at work, other actions running),
# one wait per action (a new one taking its place), refusals, and ending one
at(100000, 'runAfterList')
at(100000, 'runActionBackground', project='api-gateway', action='release', inputValues={}, runId='run-ra')
at(100100, 'runAfterOptions', project='storefront', action='lint')
at(100100, 'runAfterOptions', project='api-gateway', action='test')
at(100100, 'runAfterOptions', project='api-gateway', action='release')
at(100100, 'runAfterOptions', project='blog', action='new-post')
at(100100, 'runAfterOptions', project='nope', action='x')
at(100600, 'runAfterArm', project='storefront', action='lint', actionLabel='Lint', on='ciPassed',
   target='feat/checkout-redesign', label='CI passes on feat/checkout-redesign', chip='after CI',
   now='1 failed', inputValues={})
at(100600, 'runAfterArm', project='api-gateway', action='test', actionLabel='Test', on='actionFinished',
   target='run-ra', label='🚀 Release finishes', chip='after 🚀 Release', now='running',
   inputValues={'env': 'staging'}, armedAt=1792089000000)
at(100700, 'runAfterArm', project='storefront', action='lint', actionLabel='Lint', on='agentFinished',
   target='demo-storefront-1', label='Claude finishes', chip='after Claude', now='working', inputValues={})
at(100700, 'runAfterArm', project='blog', action='new-post', on='tagPushed', target='main')
at(100700, 'runAfterArm', project='blog', action='', on='ciPassed', target='main')
at(100700, 'runAfterArm', project='blog', action='new-post', on='ciPassed')
at(101000, 'runAfterList')
at(101200, 'runAfterCancel', project='storefront', action='lint')
at(101200, 'runAfterCancel', project='storefront', action='nope')
at(101500, 'runAfterList')
# Continue in another agent: a new Claude tab handed to Codex, then refused for the tab's
# own agent, for a Gemini tab and for a tab that isn't there
at(102400, 'newTerminal', project='storefront', agent='claude', model='', effort='', prompt='')
at(102500, 'continueInAgent', project='storefront', id='demo-storefront-3', agent='codex')
at(102600, 'continueInAgent', project='storefront', id='demo-storefront-3', agent='claude')
at(102600, 'continueInAgent', project='storefront', id='demo-storefront-2', agent='codex')
at(102600, 'continueInAgent', project='storefront', id='nope', agent='codex')
# To-dos: the list, a new one placed below Up next, ticking and putting back, moving,
# deleting, running (Running, then waiting for review) and what's refused
at(104000, 'todos')
at(104100, 'todoAdd', project='storefront', text='Write the release notes')
at(104100, 'todoAdd', project='', text='   ')
at(104200, 'todoUpdate', id='todo-3', status='done')
at(104300, 'todoUpdate', id='todo-3', status='todo')
at(104300, 'todoUpdate', id='todo-2', status='running')
at(104300, 'todoUpdate', id='nope', status='done')
at(104400, 'todoMove', id='todo-6', before='todo-2')
at(104400, 'todoMove', id='todo-5', after='todo-6')
at(104400, 'todoMove', id='todo-4')
at(104400, 'todoMove', id='todo-4', before='nope')
at(104500, 'todoRemove', id='todo-7')
at(104500, 'todoRemove', id='todo-7')
at(104600, 'todoRun', id='todo-2', agent='codex', where='copy')
at(104600, 'todoRun', id='todo-2', agent='codex', where='copy')
at(104600, 'todoRun', id='todo-4', agent='claude', where='here')
# what a finished one's agent said and changed, in the project, in a copy and with neither
at(104000, 'todoResult', id='todo-1'); at(104000, 'todoResult', id='todo-6'); at(104000, 'todoResult', id='nope')
# A to-do's day: one added with a day and one given a day wait at the end, soonest first,
# wherever they're moved; a new one is placed without counting them; today brings one to
# the top; ticking keeps the day, any day and running let go of it, and what isn't a day
at(105000, 'todoAdd', project='blog', text='Renew the domain', nextOn='2026-10-20')
at(105000, 'todoAdd', project='blog', text='Renew it', nextOn='someday')
at(105100, 'todoUpdate', id='todo-5', nextOn=' 2026-10-19 ')
at(105100, 'todoUpdate', id='todo-5', nextOn='2026-13-01')
at(105200, 'todoAdd', project='storefront', text='Thank the beta testers')
at(105300, 'todoMove', id='todo-5', before='todo-3')
at(105400, 'todoUpdate', id='todo-8', nextOn='2026-10-15')
at(105500, 'todoUpdate', id='todo-5', status='done'); at(105500, 'todoUpdate', id='todo-5', status='todo')
at(105600, 'todoUpdate', id='todo-5', nextOn='')
at(105700, 'todoUpdate', id='todo-8', nextOn='2026-10-16')
at(105800, 'todoRun', id='todo-new-2', agent='claude', where='here')
# A to-do for a tab that's open: refused where no agent tab has that id, else it waits in
# the tab's prompt box (the tab's draft) until it's sent from there, or goes at once
at(105900, 'todoRun', id='todo-new-3', where='tab', tab='nope')
at(105910, 'todoRun', id='todo-new-3', where='tab', tab='demo-storefront-2')
# The draft names the to-do while the phone rewords it, and lets it go once it's cleared
at(105911, 'composerDraft', id='demo-storefront-2', text='Reworded on the phone')
at(105912, 'sub', id='demo-storefront-2')
at(105913, 'composerDraft', id='demo-storefront-2', text='')
at(105914, 'todoRun', id='todo-new-3', where='tab', tab='demo-storefront-2')
at(105920, 'todoRun', id='todo-new-3', agent='gemini', tab='demo-storefront-2')
at(105921, 'composerDraft', id='demo-storefront-2', text='')
at(105930, 'todoRun', id='todo-new-1', where='tab', tab='demo-storefront-4', send=True)
# Queued prompts: two held for a Claude tab, one for a tab that's gone, Send now on the
# first, and the second going in once Claude is done with it
at(106000, 'queuePrompt', project='storefront', terminalId='demo-storefront-3', text='Also bump the version')
at(106000, 'queuePrompt', project='storefront', terminalId='demo-storefront-3', text='Then open a PR', reqId='q2')
at(106000, 'queuePrompt', project='storefront', terminalId='nope', text='Lost')
at(106100, 'queued')
at(106100, 'queuedRemove', id='nope')
at(106200, 'queuedSendNow', id='demo-queued-1')
at(109500, 'todos')
# Run in Terminal: a plain shell with a command of two lines left whole at its prompt,
# and an agent's tab, which takes no typed command
at(109600, 'newTerminal', project='blog', typed='npm run lint &&\n  npm test')
at(109600, 'newTerminal', project='blog', agent='claude', typed='ls')
at(109700, 'terminals', project='blog'); at(109700, 'sub', id='demo-blog-2')
# Undo this turn: the Claude tab's sample run, just over, listed, asked about, undone and
# brought back, then turns lpm doesn't keep
cp = 'cp-demo-storefront-claude/ask'
at(41600, 'undoTurns', terminalId='demo-storefront-claude', reqId='u1')
at(41600, 'undoTurns', terminalId='nope', reqId='u2')
at(41600, 'undoTurnPlan', checkpoint=cp, paths=['lib/payments.ts'], reqId='u3')
at(41600, 'undoTurnPlan', checkpoint='nope', reqId='u4')
at(41700, 'undoTurn', terminalId='demo-storefront-claude', checkpoint=cp, whole=False, reqId='u5')
at(41700, 'git', project='storefront'); at(41700, 'undoTurns', terminalId='demo-storefront-claude', reqId='u6')
at(41800, 'undoTurnRedo', terminalId='demo-storefront-claude', undo='demo-undo-1', reqId='u7')
at(41800, 'undoTurnRedo', terminalId='demo-storefront-claude', undo='demo-undo-1', reqId='u8')
at(41800, 'undoTurn', terminalId='demo-storefront-claude', checkpoint='nope', whole=True, reqId='u9')
at(41900, 'git', project='storefront')
# One of its files, undone, asked about again and brought back
for path in ['components/CheckoutForm.tsx', 'nope.ts']:
    at(42450, 'undoFilePlan', checkpoint=cp, path=path, reqId='u10')
at(42450, 'undoFile', terminalId='demo-storefront-claude', checkpoint=cp, path='components/CheckoutForm.tsx', reqId='u11')
at(42460, 'undoFilePlan', checkpoint=cp, path='components/CheckoutForm.tsx', reqId='u12')
at(42460, 'undoFile', terminalId='demo-storefront-claude', checkpoint='nope', path='README.md', reqId='u13')
at(42470, 'undoTurnPlan', checkpoint=cp, reqId='u14'); at(42470, 'undoTurns', terminalId='demo-storefront-claude', reqId='u15')
at(42480, 'undoTurnRedo', terminalId='demo-storefront-claude', undo='demo-undo-2', reqId='u16')
# MCP servers: the lists in a project, outside one and for no such project, two forms and
# a gone one, the switches, saves that keep a value, go stale, add, or are refused, a
# remove, and a global one with a secret written in it, read from another project
def mcp_server(name, previous=None, group='project', transport='stdio', command='npx', args=(), url='',
               env=(), headers=(), agents=('claude', 'codex'), base=None, private=False):
    return {'name': name, 'previous': previous, 'group': group, 'private': private, 'transport': transport,
            'command': command, 'args': list(args), 'url': url, 'env': list(env), 'headers': list(headers),
            'agents': list(agents), 'base': base or {}}
def mcp_entry(key, value=None, shell=None, was=None):
    return {'key': key, 'value': value, 'fromShell': shell, 'was': was}
pg = mcp_server('postgres', 'project:postgres', args=['-y', '@modelcontextprotocol/server-postgres'],
                env=[mcp_entry('PGUSER', was='PGUSER'), mcp_entry('PGPASSWORD', 'rotated')], agents=['claude'],
                base={'claude:project:': 'v1'})
at(107000, 'mcpServers', project='storefront', reqId='m1')
at(107000, 'mcpServers', project='', reqId='m2')
at(107000, 'mcpServers', project='nope', reqId='m3')
at(107000, 'mcpServer', project='storefront', key='project:postgres', reqId='m4')
at(107000, 'mcpServer', project='storefront', key='global:figma', reqId='m5')
at(107000, 'mcpServer', project='storefront', key='global:gone', reqId='m6')
at(107100, 'mcpServerEnabled', project='storefront', key='global:context7', on=False, reqId='m7')
at(107100, 'mcpServerEnabled', project='storefront', key='global:context7', on=False, agent='codex', reqId='m8')
at(107100, 'mcpServerEnabled', project='storefront', key='project:postgres', on=False, reqId='m9')
at(107100, 'mcpServerEnabled', project='storefront', key='global:playwright', on=False, reqId='m10')
at(107200, 'mcpServerSave', project='storefront', server=pg, reqId='m11')
at(107200, 'mcpServerSave', project='storefront', server=pg, reqId='m12')
at(107300, 'mcpServerSave', project='storefront', reqId='m13', server=mcp_server(
    'github', args=['-y', '@modelcontextprotocol/server-github'], env=[mcp_entry('GITHUB_TOKEN', shell='GITHUB_TOKEN')]))
at(107300, 'mcpServerSave', project='storefront', reqId='m14',
   server=mcp_server('stream', transport='sse', command='', url='https://a.dev/sse'))
at(107300, 'mcpServerSave', project='', reqId='m15', server=mcp_server('here', command='x'))
at(107300, 'mcpServerSave', project='storefront', reqId='m16', server=mcp_server('context7', group='global', command='x'))
at(107400, 'mcpServerRemove', project='storefront', key='project:github', base={'claude:project:': 'v1'}, reqId='m17')
at(107400, 'mcpServerRemove', project='storefront', key='project:gone', base={}, reqId='m18')
at(107400, 'mcpServerSave', project='storefront', reqId='m19', server=mcp_server(
    'linear', group='global', transport='http', command='', url='https://mcp.linear.app/mcp',
    headers=[mcp_entry('Authorization', 'Bearer abc123'), mcp_entry('X-Team', 'core')], agents=['claude']))
at(107500, 'mcpServers', project='blog', reqId='m20')
at(107500, 'mcpServer', project='blog', key='global:linear', reqId='m21')
# a worker set to start again after a crash: it comes back, crashes again, and Stop
# Trying leaves it down; saved without the switch, it keeps what it had
at(98000, 'saveService', project='storefront', key='worker', payload={'cmd': 'npm run worker', 'restart': 'on-crash'})
at(98400, 'serviceBody', project='storefront', key='worker')
at(98500, 'toggleService', name='storefront', service='worker')
at(102100, 'projects')
at(104200, 'projects')
at(107000, 'projects')
at(107100, 'stopRestarting', name='storefront', service='worker')
at(107200, 'stopRestarting', name='storefront', service='nope')
at(107500, 'projects')
at(107600, 'saveService', project='storefront', key='worker', payload={'cmd': 'npm run worker -- --once'})
at(108000, 'serviceBody', project='storefront', key='worker')
at(108100, 'readConfig', project='storefront', layer='project')
# kept answers: the seeded ones, and what the scripted session printed
at(700, 'answers', id='demo-mobile-app-claude', project='mobile-app', limit=1, reqId='a1')
at(700, 'answers', id='demo-mobile-app-codex', project='mobile-app', limit=0)
at(700, 'answers', id='nope', project='mobile-app', reqId=4)
at(107000, 'answers', id='demo-storefront-claude', project='storefront', limit=50, reqId='a2')
# an agent started on an issue: refused for one the repository doesn't have, then in a
# worktree on the issue's branch that closes it, and in the project itself
at(108500, 'startFromIssue', project='blog', number=45, title='Cart badge', agent='claude', model='',
   effort='', prompt='Work on issue #45', reqId='si1', closeIssue=True, where='worktree')
at(108500, 'startFromIssue', project='storefront', number=9, title='Nope', agent='claude', model='',
   effort='', prompt='Work on issue #9', reqId='si2', closeIssue=True, where='worktree')
at(108600, 'startFromIssue', project='storefront', number=45,
   title='Cart badge keeps the old count after checkout', agent='claude', model='sonnet', effort='high',
   prompt='Work on issue #45: Cart badge keeps the old count after checkout', reqId='si3',
   closeIssue=True, where='worktree', url='https://github.com/example/storefront/issues/45')
at(108600, 'startFromIssue', project='storefront', number=38, title='Split checkout into two steps',
   agent='codex', model='', effort='', prompt='Work on issue #38', reqId='si4', closeIssue=False,
   where='here')
# from a branch the project doesn't have, then from origin's, named apart from the first
at(108700, 'startFromIssue', project='storefront', number=45, title='Cart badge', agent='claude',
   model='', effort='', prompt='Work on issue #45', reqId='si5', closeIssue=True, where='worktree',
   **{'from': 'gone'})
at(108700, 'startFromIssue', project='storefront', number=45, title='Cart badge', agent='claude',
   model='', effort='', prompt='Work on issue #45', reqId='si6', closeIssue=True, where='worktree',
   url='https://github.com/example/storefront/issues/45', **{'from': 'origin/main'})
# sharing a tab: a moment after the link is made, Sam waits to be let in
at(102700, 'tabShares')
at(102700, 'shareTab', project='storefront', id='nope', label='Nope')
at(102700, 'shareTab', project='blog', id='demo-blog-1', label='Terminal 1')
at(102800, 'shareTab', project='blog', id='demo-blog-1', label='Server')
at(104800, 'shareEdit', share='demo-share-1', op='respond', request='demo-waiting-2', allow=True)
at(104900, 'shareEdit', share='demo-share-1', op='guestCanType', guest='demo-waiting-2', canType=True)
at(105000, 'shareEdit', share='demo-share-1', op='declineAsk', guest='demo-waiting-2')
at(105100, 'shareEdit', share='demo-share-1', op='takeKeyboards')
at(105200, 'shareEdit', share='demo-share-1', op='canType', canType=True)
at(105300, 'shareEdit', share='demo-share-1', op='removeGuest', guest='demo-waiting-2')
at(105400, 'shareEdit', share='demo-share-1', op='respond', request='gone', allow=False)
at(105500, 'shareEdit', share='demo-share-1', op='bogus')
at(105600, 'shareEdit', share='demo-share-1', op='stop')
at(105700, 'shareEdit', share='demo-share-1', op='stop')
at(105800, 'tabShares')
at(109500, 'projects')
# a service started again and stopped outright, one that runs and one that doesn't
at(109500, 'restartService', name='storefront', service='web')
at(109500, 'stopService', name='storefront', service='api')
at(109500, 'restartService', name='storefront', service='nope')
at(110600, 'services', project='storefront')
# an agent started in a mode, and the mode its chat says
at(109700, 'newTerminal', project='blog', agent='claude', model='', effort='', mode='plan', prompt='Plan the archive page')
at(109700, 'newTerminal', project='blog', agent='gemini', model='', effort='', mode='acceptEdits', prompt='')
at(109700, 'terminals', project='blog')
for id in ['demo-blog-5', 'demo-blog-6']:
    at(109800, 'conversationWatch', id=id, project='blog')
# the Mac mini, last seen awake, then away; Wake doesn't reach it
at(2200, 'machines'); at(2200, 'machines')
at(2300, 'machineStep', slug='demo-mini', step='reconnect'); at(2300, 'machineStep', slug='nope', step='wake')
at(2300, 'machineStep', slug='demo-mini', step='wake'); at(2400, 'machineStep', slug='demo-mini', step='wake')
at(8500, 'machines')
# the agent at work in api-gateway: its pictures, a step cut and whole, its first message,
# the two approvals it stops for, and the file its turn changed undone
work = 'demo-api-gateway-claude'
base = 1792089000123
at(110700, 'conversationWatch', id=work, project='api-gateway'); at(110700, 'sub', id=work)
for index in range(4):
    at(110700, 'conversationImage', id=work, item=work + '/traffic', index=index, reqId='i%d' % index)
at(110700, 'conversationImage', id=work, item=work + '/limit', index=0, reqId='i4')
for step, whole in [('race', False), ('race', True), ('bucket', False), ('go-test', False), ('todos', False)]:
    at(110700, 'conversationDetail', id=work, item=work + '/' + step, whole=whole)
at(113000, 'in', id=work, d='Go on with the table and the route\r')
at(114200, 'status', project='api-gateway')
at(114200, 'agentDialog', project='api-gateway', terminalId=work)
for step in ['vet', 'migrate', 'route']:
    at(114200, 'conversationDetail', id=work, item=work + '/' + step)
at(114500, 'answerAgent', project='api-gateway', terminalId=work, action='pick', key='claude_code_' + work,
   ts=base + 114100, dialog='demo-approve-migrate', option='1', reqId='y1')
at(115800, 'agentDialog', project='api-gateway', terminalId=work)
at(115900, 'answerAgent', project='api-gateway', terminalId=work, action='input', key='claude_code_' + work,
   ts=base + 115700, dialog='demo-approve-route', option='1', text='And log it', reqId='y2')
at(119500, 'agentAnswers', id=work, project='api-gateway'); at(119500, 'terminals', project='api-gateway')
at(119500, 'undoFilePlan', checkpoint='cp-' + work + '/8', path='internal/routes.go', reqId='y3')
at(119500, 'undoFile', terminalId=work, checkpoint='cp-' + work + '/8', path='internal/routes.go', reqId='y4')
at(119600, 'undoTurnRedo', terminalId=work, undo='demo-undo-3', reqId='y5')
# two messages waiting in its queue, the first taken back, then one it has read
at(121000, 'in', id=work, d='One more thing\r')
at(121200, 'in', id=work, d='first\r'); at(121300, 'in', id=work, d='second\r')
at(121400, 'takeBack', project='api-gateway', terminalId=work, queued=['first', 'second'], at=0, reqId='k1')
at(125000, 'takeBack', project='api-gateway', terminalId=work, queued=['second'], at=0, reqId='k2')
at(125000, 'takeBack', project='api-gateway', terminalId='nope', queued=['x'], at=3, reqId='k3')
# the plan a new Claude tab was started for, sent back with words, then approved
at(112800, 'agentDialog', project='blog', terminalId='demo-blog-5')
at(113000, 'answerAgent', project='blog', terminalId='demo-blog-5', action='input', key='claude_code_demo-blog-5',
   ts=base + 112700, dialog='demo-approve-plan-1', option='3', text='Keep the old links', reqId='p1')
at(115000, 'agentDialog', project='blog', terminalId='demo-blog-5')
at(115200, 'answerAgent', project='blog', terminalId='demo-blog-5', action='pick', key='claude_code_demo-blog-5',
   ts=base + 114800, dialog='demo-approve-plan-2', option='2', reqId='p2')
at(118000, 'terminals', project='blog')
# the copies a spoken plan made, set up by the script saved before: what it printed, one
# stopped, then the other merged into the project it was made from
at(116500, 'copySetupOutput', project='storefront-4')
at(116600, 'stopCopySetup', project='storefront-5'); at(116600, 'copySetupOutput', project='storefront-5')
at(116700, 'copyMerge', project='storefront-4'); at(116700, 'copyMerge', project='storefront')
at(116800, 'gitCommit', project='storefront-4', message='Fix the badge', files=['components/CheckoutForm.tsx'])
at(122000, 'copyMerge', project='storefront-4'); at(122000, 'copyMergeInto', project='storefront-4')
at(123000, 'copyMerge', project='storefront-4')
at(123000, 'git', project='storefront-4'); at(123000, 'git', project='storefront')
at(125500, 'copySetupOutput', project='storefront-4')
# a run of the assistant's goes on in a terminal of the project it ran in
at(125600, 'continueJobRun', project='blog', jobId='shared', at=0); at(125700, 'terminals', project='blog')
# notes found in the other projects; a copy writes in
# its original's notebook, and a chat without a name takes its first note's words
at(126100, 'notesSearchOthers', project='storefront', query='bug'); at(126100, 'notesSearchOthers', project='storefront-4', query='the', limit=3)
at(126100, 'notesSearchOthers', project='storefront', query=' ')
at(126100, 'notesMentions', project='storefront', query='', limit=20, reqId='nm1'); at(126100, 'notesMentions', project='storefront', query='the', limit=2, reqId='nm2')
at(126200, 'notesChats', project='storefront-4'); at(126200, 'notesSearch', project='storefront-4', query='accordion')
at(126300, 'notesCreateChat', project='storefront-4', title='New chat')
at(127000, 'notesAddMessage', project='storefront-4', chatId='chat-83', text='\n Ask the bank about the refund limits before Monday\nand write it down')
at(127600, 'notesAddMessage', project='storefront', chatId='chat-83', text='A second note')
at(128200, 'notesChats', project='storefront')
# agents may use a skill on their own, and a save that doesn't say keeps it so
at(126000, 'lpmCommandSave', project='storefront', reqId='g1', previous=None, command={**cmd('global', None, 'on-its-own'), 'agentsCanUse': True})
at(126300, 'lpmCommandSave', project='storefront', reqId='g2', previous={'scope': 'global', 'folder': None, 'name': 'on-its-own'}, command=cmd('global', None, 'by-itself'))
# an agent still running starts again in its tab; a shell doesn't
at(126000, 'restartTerminal', project='storefront', id='demo-storefront-2', running=True)
at(126000, 'restartTerminal', project='storefront', id='demo-storefront-1', running=True)
at(126000, 'todoUpdate', id='todo-6', project=' blog '); at(126300, 'todoUpdate', id='todo-6', project='')
at(126600, 'todoRun', id='todo-6', agent='claude', where='here')
at(127000, 'memory', project='storefront'); at(127000, 'memory', project='blog')
# a service whose secret isn't there doesn't start, on its own or with the project
at(128500, 'saveService', project='storefront', key='mailer', previousKey='', payload={'cmd': 'npm run mail', 'env': {'MAIL_TOKEN': 'op://Dev/Mailer/token'}})
at(129000, 'toggleService', name='storefront', service='mailer'); at(129000, 'start', name='storefront')
steps.append({'at': 131000})
steps.sort(key=lambda s: s['at'])
for s in steps:
    print(json.dumps(s))

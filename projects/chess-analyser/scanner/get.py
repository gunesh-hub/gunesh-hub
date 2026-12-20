import os, subprocess,concurrent.futures
def fetch(o):
 s,p=o
 os.makedirs('pieces/'+s, exist_ok=True)
 url='https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/'+s+'/'+p+'.svg'
 path='pieces/'+s+'/'+p+'.svg'
 if not os.path.exists(path):subprocess.run(['curl','-fsSL','--max-time','25','--retry','1',url,'-o',path])
with concurrent.futures.ThreadPoolExecutor(10) as pool:
 list(pool.map(fetch, [(s,c+p) for s in ('cburnett','merida','chessnut','staunty','leipzig','chess7','mpchess','maestro','fresca','california','tatiana','cardinal','dubrovny','kiwen-suwi') for c in 'wb' for p in 'KQRBNP']))

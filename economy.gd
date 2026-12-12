extends RefCounted
const TOOLS:Array=[
 ["Ручная",1.0,.64,3.05,.42,26.,0,Color("#aeb4b5")],
 ["Крот",1.7,.88,3.25,.43,42.,32,Color("#bb8754")],
 ["Скат",2.8,1.10,3.55,.46,58.,200,Color("#61a5af")],
 ["Титан",4.8,1.31,3.8,.48,80.,720,Color("#8c8eac")],
 ["Магма",8.7,1.56,4.05,.46,115.,2100,Color("#bc694e")],
 ["Зенит",15.5,1.76,4.3,.43,168.,4900,Color("#e1ac69")]
]
const UPGRADE:Array=[1.,1.25,1.5,1.85,2.2,2.7,3.25,4.,5.]
const STORAGE:Array=[1.,1.42,1.88,2.4,3.0,3.8,4.8,6.,8.]
const RATES:Dictionary={
 "yield":[17,48,125,280,540,1150,2375,4720],
 "sale":[22,61,145,330,650,1310,2550,5100],
 "bag":[26,75,175,370,790,1630,3380,6700]
}
const LABEL:Dictionary={"yield":"Добыча","sale":"Цена сдачи","bag":"Рюкзак"}
var money:int=0
var shovel:int=0
var yield_level:int=0
var sale_level:int=0
var bag_level:int=0
var load_mass:float=0.
var raw_value:float=0.
var earned:int=0
var sold_mass:float=0.
var carry_cent:float=0.
var inventory:Dictionary={}
func stats()->Dictionary:
 var tool:Array=TOOLS[shovel]
 return {"name":tool[0],"power":tool[1],"radius":tool[2],"reach":tool[3],"cooldown":tool[4],"capacity":float(tool[5])*STORAGE[bag_level],"yield":UPGRADE[yield_level],"sale":UPGRADE[sale_level],"color":tool[7],"tier":shovel}
func can_dig()->bool:
 return float(stats().capacity)-load_mass>.00001
func add(id:int, raw_mass:float, rate:float)->float:
 if not is_finite(raw_mass) or not is_finite(rate) or raw_mass<=0. or rate<0.:
  return 0.
 var s:Dictionary=stats()
 var kg:float=maxf(0.,minf(raw_mass*float(s["yield"]),float(s.capacity)-load_mass))
 if kg>.00001:
  load_mass+=kg
  raw_value+=kg*rate
  inventory[id]=float(inventory.get(id,0.))+kg
 return kg
func inventory_value()->int:
 if load_mass<=.00001:return 0
 return floori(raw_value*UPGRADE[sale_level]+carry_cent+1e-8)
func sell()->int:
 if load_mass<=.00001:return 0
 var settle:float=raw_value*UPGRADE[sale_level]+carry_cent
 var amt:int=floori(settle+1e-8)
 carry_cent=clampf(settle-float(amt),0.,.999999999)
 money+=amt
 earned+=amt
 sold_mass+=load_mass
 inventory.clear()
 load_mass=0.
 raw_value=0.
 return amt
func level(id:String)->int:
 match id:
  "shovel":return shovel
  "yield":return yield_level
  "sale":return sale_level
  "bag":return bag_level
 return -1
func offers()->Array:
 var all:Array=[]
 var j:int=mini(shovel+1,TOOLS.size()-1)
 var t:Array=TOOLS[j]
 all.append({"id":"shovel","title":"Лопата «%s»"%str(t[0]),"desc":"Радиус %.2f м · Удар %.1f"%[t[2],t[1]],"cost":t[6],"level":shovel,"max":TOOLS.size()-1,"available":shovel<TOOLS.size()-1 and money>=int(t[6])})
 for id in ["yield","sale","bag"]:
  var k:int=level(id)
  var nxt:int=mini(k+1,8)
  var cur:float=UPGRADE[k] if id!="bag" else STORAGE[k]*float(TOOLS[shovel][5])
  var new:float=UPGRADE[nxt] if id!="bag" else STORAGE[nxt]*float(TOOLS[shovel][5])
  var price:int=RATES[id][k] if k<8 else 0
  var desc:String=("×%.2f → ×%.2f" if id!="bag" else "%.0f → %.0f кг")%[cur,new]
  all.append({"id":id,"title":LABEL[id],"desc":desc,"cost":price,"level":k,"max":8,"available":k<8 and money>=price})
 return all
func buy(id:String)->bool:
 for opt in offers():
  if str(opt.id)==id and bool(opt.available):
   money-=int(opt.cost)
   match id:
    "shovel":shovel+=1
    "yield":yield_level+=1
    "sale":sale_level+=1
    "bag":bag_level+=1
   return true
 return false
func export_data()->Dictionary:
 return {"m":money,"sh":shovel,"yd":yield_level,"sl":sale_level,"b":bag_level,"kg":load_mass,"val":raw_value,"earn":earned,"sold":sold_mass,"part":carry_cent,"inv":inventory.duplicate()}
func import_data(x:Dictionary)->bool:
 if not x.has("m") or not x.has("sh") or not x.has("yd"):return false
 money=clampi(int(x.get("m",0)),0,2000000000)
 shovel=clampi(int(x.get("sh",0)),0,TOOLS.size()-1)
 yield_level=clampi(int(x.get("yd",0)),0,8)
 sale_level=clampi(int(x.get("sl",0)),0,8)
 bag_level=clampi(int(x.get("b",0)),0,8)
 load_mass=clampf(float(x.get("kg",0)),0.,float(stats().capacity))
 raw_value=clampf(float(x.get("val",0)),0.,2e9) if load_mass>0. else 0.
 earned=clampi(int(x.get("earn",0)),0,2000000000)
 sold_mass=clampf(float(x.get("sold",0)),0.,2e9)
 carry_cent=clampf(float(x.get("part",0)),0.,.999999999)
 if x.get("inv",{}) is Dictionary: inventory=x.get("inv",{}).duplicate()
 return true

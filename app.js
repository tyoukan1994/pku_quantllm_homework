'use strict'
const $=s=>document.querySelector(s), app=$('#app'), cache=new Map()
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=(n,k=3)=>n==null?'—':Number(n).toFixed(k)
const pct=(n,k=2)=>n==null?'—':fmt(n*100,k)+'%'
const signed=(n,k=2)=>(n>0?'+':'')+fmt(n,k)
const tone=n=>n>0?'up':n<0?'down':''
const bp=n=>signed(n*1e4,2)+' bp'
const metrics=list=>`<div class="metrics ${list.length===4?'four':''}">${list.map(([k,v,t])=>`<div class="metric"><small>${k}</small><b class="${t||''}">${v}</b></div>`).join('')}</div>`
const table=(cols,rows)=>`<div class="tablewrap"><table><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
const opts=(ls,sel)=>ls.map(([v,l])=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(l)}</option>`).join('')
// The tiny index series are bundled with the home overview.
cache.set('indices',Promise.resolve({"dates":["2024-12-31","2025-01-08","2025-01-15","2025-01-22","2025-02-06","2025-02-13","2025-02-20","2025-02-27","2025-03-06","2025-03-13","2025-03-20","2025-03-27","2025-04-03","2025-04-11","2025-04-18","2025-04-25","2025-05-07","2025-05-14","2025-05-21","2025-05-28","2025-06-05","2025-06-12","2025-06-19","2025-06-26","2025-07-03","2025-07-10","2025-07-17","2025-07-24","2025-07-31","2025-08-07","2025-08-14","2025-08-21","2025-08-28","2025-09-04","2025-09-11","2025-09-18","2025-09-25","2025-10-10","2025-10-17","2025-10-24","2025-10-31","2025-11-07","2025-11-14","2025-11-21","2025-11-28","2025-12-05","2025-12-12","2025-12-19","2025-12-26","2026-01-06","2026-01-13","2026-01-20","2026-01-27","2026-02-03","2026-02-10","2026-02-25","2026-03-04","2026-03-11","2026-03-18","2026-03-25","2026-04-01","2026-04-09","2026-04-16","2026-04-23","2026-04-30","2026-05-12","2026-05-19","2026-05-26","2026-06-02","2026-06-09","2026-06-16","2026-06-24","2026-07-01","2026-07-08","2026-07-15","2026-07-22","2026-07-29","2026-08-05","2026-08-12","2026-08-19","2026-08-26","2026-09-02","2026-09-09","2026-09-16","2026-09-23","2026-10-08","2026-10-15","2026-10-22","2026-10-29","2026-11-05","2026-11-12","2026-11-19","2026-11-26","2026-12-03","2026-12-10","2026-12-11"],"items":[{"id":"300","total":0.0657586928,"drawdown":-0.2189175707,"vol":0.1691815655,"n":300,"count":30,"trade":"2026-12-01","name":"沪深300","about":"A股大盘基准","kind":"宽基","code":"H00300"},{"id":"500","total":0.1656487327,"drawdown":-0.3471776345,"vol":0.2554984023,"n":500,"count":31,"trade":"2026-12-01","name":"中证500","about":"A股中盘基准","kind":"宽基","code":"H00905"},{"id":"50","total":0.1075189367,"drawdown":-0.116398333,"vol":0.1441523628,"n":50,"count":27,"trade":"2026-12-01","name":"上证50","about":"沪市大盘代表","kind":"宽基","code":"H00016"},{"id":"800","total":0.0915464574,"drawdown":-0.2509593796,"vol":0.1875599549,"n":800,"count":33,"trade":"2026-12-01","name":"中证800","about":"沪深300与中证500当期成分的并集","kind":"宽基","code":"H00906"},{"id":"eq300","total":0.0914319612,"drawdown":-0.176682841,"vol":0.1609429351,"n":300,"count":30,"trade":"2026-12-01","name":"沪深300等权","about":"同沪深300成分，按发布方规则等权","kind":"等权","code":"H00984"},{"id":"eq500","total":0.1821669799,"drawdown":-0.2726672951,"vol":0.2139743497,"n":500,"count":31,"trade":"2026-12-01","name":"中证500等权","about":"同中证500成分，按发布方规则等权","kind":"等权","code":"H00982"},{"id":"eq50","total":0.0969119412,"drawdown":-0.1273596112,"vol":0.1444851574,"n":50,"count":27,"trade":"2026-12-01","name":"上证50等权","about":"同上证50成分，按发布方规则等权","kind":"等权","code":"H00050"},{"id":"broad200","total":0.0937785226,"drawdown":-0.1431864208,"vol":0.1353348794,"n":200,"count":8,"trade":"2026-10-08","name":"沪深规模200","about":"沪深非风险警示股按流通规模近似值排序","kind":"全市场","code":"DJ101","nav":[1.0,0.965296,0.961915,0.956069,0.968906,0.984933,0.988944,0.993051,0.988167,0.979432,0.995174,0.989312,0.976208,0.949501,0.964374,0.968338,0.976836,1.005393,0.997889,0.981455,0.990216,0.994771,0.990969,1.019274,1.019738,1.03656,1.039366,1.064167,1.050367,1.063756,1.075475,1.102565,1.125394,1.114549,1.142734,1.121944,1.132294,1.140333,1.1362,1.174961,1.1667,1.179176,1.173547,1.143823,1.151995,1.159973,1.154853,1.157266,1.170869,1.201995,1.195856,1.178102,1.168313,1.156749,1.176726,1.172146,1.159299,1.175766,1.170223,1.141122,1.147246,1.154813,1.191442,1.204989,1.210557,1.235546,1.216365,1.231948,1.225458,1.203759,1.2235,1.229967,1.22526,1.198593,1.2183,1.216692,1.201089,1.204658,1.213286,1.202761,1.208145,1.211026,1.213188,1.192304,1.194755,1.160379,1.131771,1.105142,1.108911,1.108661,1.097971,1.094074,1.080479,1.116411,1.101814,1.093779]},{"id":"star50","total":0.3176382337,"drawdown":-0.5142826605,"vol":0.4160237635,"n":50,"count":8,"trade":"2026-10-08","name":"科创规模50","about":"科创板按流通规模近似值选取前 50","kind":"板块","code":"DJ102","nav":[1.0,0.972541,0.990945,0.995982,1.038039,1.04613,1.065568,1.130459,1.132841,1.075491,1.070196,1.045599,1.025237,1.011637,1.011725,1.009875,1.0379,1.018524,0.998317,0.96798,0.999922,0.983574,0.973826,1.002816,0.997317,0.986691,1.022513,1.053917,1.075201,1.084282,1.116972,1.18395,1.396653,1.24967,1.334227,1.372376,1.437952,1.398972,1.321309,1.428814,1.392507,1.387243,1.332337,1.260686,1.306701,1.317345,1.339126,1.301429,1.340587,1.408152,1.458434,1.465782,1.534645,1.441782,1.44083,1.428762,1.35069,1.379401,1.339404,1.294835,1.287439,1.338826,1.424625,1.441952,1.590305,1.754835,1.788099,1.888,1.708487,1.703657,1.803452,2.039638,2.194938,2.055512,1.950712,1.846916,1.669528,1.709807,1.756984,1.682154,1.629959,1.638408,1.604519,1.63983,1.674704,1.465482,1.344901,1.278211,1.206801,1.246285,1.287683,1.220974,1.124567,1.364695,1.361929,1.317638]},{"id":"gem100","total":0.0327434753,"drawdown":-0.496290664,"vol":0.3387544714,"n":100,"count":8,"trade":"2026-10-08","name":"创业规模100","about":"创业板按流通规模近似值选取前 100","kind":"板块","code":"DJ103","nav":[1.0,0.937593,0.955848,0.982838,0.996053,1.025237,1.048033,1.063611,1.053744,1.0193,1.034596,1.005788,0.960591,0.895945,0.889638,0.909741,0.933688,0.973144,0.964837,0.930388,0.962167,0.973994,0.952015,0.992515,1.011963,1.019792,1.047402,1.083819,1.066808,1.072755,1.122294,1.173057,1.255425,1.235143,1.337865,1.37033,1.428815,1.379107,1.302281,1.396662,1.399241,1.396275,1.356543,1.277482,1.334305,1.359496,1.396114,1.365185,1.411151,1.448073,1.449022,1.420628,1.447391,1.442098,1.444894,1.462089,1.380749,1.467268,1.460125,1.443088,1.422837,1.462778,1.587314,1.620409,1.617657,1.73325,1.724186,1.777626,1.772068,1.733141,1.809994,1.877911,1.878083,1.699243,1.680591,1.579537,1.510375,1.586053,1.620402,1.57304,1.549795,1.501005,1.512139,1.485537,1.512302,1.365651,1.25412,1.153085,1.121099,1.1494,1.123514,1.025223,0.971667,1.099016,1.044455,1.032743]},{"id":"tech100","total":0.0693264808,"drawdown":-0.586749787,"vol":0.4555375698,"n":100,"count":8,"trade":"2026-10-08","name":"电子软件100","about":"电子设备与软件服务，按成交额选样","kind":"行业","code":"DJ104","nav":[1.0,0.958063,0.983208,1.031742,1.073295,1.111706,1.147862,1.189871,1.17485,1.120848,1.129022,1.055211,1.002191,0.938056,0.921779,0.936255,0.997142,1.009399,0.967972,0.938256,0.981991,0.981391,0.971486,1.011309,1.006693,1.018814,1.064556,1.057591,1.080721,1.089205,1.146446,1.211455,1.348771,1.213406,1.331284,1.37017,1.385328,1.322949,1.230288,1.329057,1.329492,1.321643,1.25937,1.197602,1.268439,1.275152,1.327874,1.290306,1.362897,1.426352,1.486957,1.436342,1.503778,1.502708,1.485412,1.520848,1.480859,1.523878,1.47935,1.454389,1.455666,1.549645,1.660888,1.731895,1.7396,1.952223,1.946584,1.981085,1.914216,1.908782,2.015567,2.211901,2.237216,1.930974,1.811385,1.594672,1.439332,1.538587,1.649975,1.589533,1.556802,1.5605,1.587631,1.627603,1.660935,1.431736,1.280453,1.22611,1.116529,1.104385,1.137639,0.997211,0.95522,1.170964,1.101693,1.069326]},{"id":"med60","total":-0.0233843454,"drawdown":-0.295055313,"vol":0.224988532,"n":60,"count":8,"trade":"2026-10-08","name":"医药制造60","about":"医药制造业按流通规模近似值选样","kind":"行业","code":"DJ105","nav":[1.0,0.955153,0.957379,0.971398,0.976603,0.97598,0.985232,1.01036,1.014106,1.003387,1.024639,1.035787,1.054408,1.016613,1.00579,1.017281,1.027248,1.025471,1.069163,1.072253,1.125971,1.177635,1.100433,1.111371,1.142731,1.140897,1.209147,1.247563,1.252918,1.239056,1.255326,1.274484,1.253156,1.266477,1.285291,1.274291,1.250347,1.225459,1.209071,1.190991,1.228379,1.193121,1.240331,1.159915,1.180738,1.173143,1.163401,1.145098,1.145129,1.15962,1.197717,1.156177,1.152717,1.104852,1.134448,1.12267,1.052565,1.105071,1.110193,1.068073,1.151285,1.125992,1.156917,1.116619,1.114289,1.123211,1.068095,1.03644,1.012609,0.973489,0.9711,0.98816,1.045026,1.023776,1.112824,1.089122,1.061274,1.064216,1.100982,1.068117,1.047693,1.022112,1.019598,0.993714,1.033273,1.008527,0.984086,0.979582,0.966711,1.035661,1.00304,0.962896,0.923983,0.96936,0.981911,0.976616]},{"id":"machine80","total":0.3606533995,"drawdown":-0.3863099194,"vol":0.2949871661,"n":80,"count":8,"trade":"2026-10-08","name":"装备制造80","about":"通用与专用设备，按流通规模近似值选样","kind":"行业","code":"DJ106","nav":[1.0,0.955136,0.979945,0.994053,1.015955,1.027072,1.065838,1.089973,1.093359,1.07124,1.088317,1.075736,1.037491,0.98767,0.972255,0.98912,1.01955,1.028207,1.013935,0.987181,1.004159,0.997878,0.989844,1.012455,1.022003,1.025283,1.053798,1.112983,1.083082,1.128716,1.156153,1.196251,1.241599,1.185814,1.268921,1.304732,1.352842,1.360062,1.271165,1.338761,1.340377,1.339983,1.305001,1.239607,1.288339,1.326263,1.373605,1.344987,1.413933,1.466245,1.533872,1.542582,1.591777,1.572559,1.580636,1.611023,1.530113,1.565139,1.502029,1.45603,1.464395,1.496287,1.547416,1.556703,1.585953,1.683867,1.720689,1.742856,1.6118,1.64602,1.712668,1.810615,1.918313,1.789084,1.733494,1.626154,1.589691,1.650335,1.700106,1.648817,1.663,1.635114,1.640664,1.614392,1.635746,1.500722,1.391359,1.355236,1.323813,1.393192,1.37508,1.280029,1.182595,1.372791,1.374688,1.360653]},{"id":"quiet100","total":0.0723180422,"drawdown":-0.1373350206,"vol":0.1191870861,"n":100,"count":24,"trade":"2026-12-01","name":"800低波100","about":"中证800内选低波动股票，波动率倒数加权","kind":"风格","code":"DJ107","nav":[1.0,0.971421,0.960999,0.955309,0.966996,0.975426,0.974901,0.970184,0.967172,0.976615,0.987886,0.992225,0.99325,0.960877,0.973745,0.980759,0.979979,0.998791,1.00209,0.997854,1.001117,1.006907,1.000467,1.018831,1.015391,1.03066,1.025153,1.056281,1.028445,1.037137,1.038075,1.063777,1.062177,1.045663,1.066228,1.054131,1.043918,1.063389,1.067182,1.07569,1.072979,1.089954,1.098974,1.068521,1.06423,1.071082,1.053363,1.060804,1.058396,1.066412,1.066468,1.061586,1.052058,1.045377,1.065985,1.062505,1.053707,1.079634,1.078456,1.059897,1.056929,1.040861,1.053866,1.051616,1.051589,1.054599,1.03685,1.019666,1.030325,1.006588,1.008086,0.972964,0.963457,0.99135,1.024238,1.04258,1.058122,1.042801,1.034944,1.034645,1.050476,1.05144,1.058796,1.043965,1.038209,1.053796,1.059387,1.036232,1.048909,1.078224,1.059056,1.0706,1.043057,1.057682,1.069312,1.072318]},{"id":"value80","total":0.1711646096,"drawdown":-0.1331889132,"vol":0.1318421232,"n":80,"count":8,"trade":"2026-10-08","name":"300价值80","about":"沪深300内按盈利与账面市值比选样","kind":"风格","code":"DJ108","nav":[1.0,0.969349,0.961261,0.948165,0.961018,0.973228,0.973135,0.97827,0.979136,0.980545,0.991984,0.989336,0.986095,0.95429,0.974967,0.975935,0.979434,1.011704,1.006515,0.995112,1.003161,1.018694,1.014388,1.043693,1.049464,1.07393,1.06091,1.112664,1.081876,1.098431,1.095695,1.113781,1.118517,1.092283,1.111508,1.081283,1.080268,1.125906,1.137858,1.152388,1.151038,1.1863,1.184901,1.152548,1.150993,1.162293,1.148255,1.158699,1.165338,1.191618,1.187935,1.180469,1.169938,1.162553,1.189327,1.184844,1.185878,1.213481,1.201607,1.174465,1.163713,1.148857,1.16265,1.160187,1.152577,1.156044,1.142042,1.119317,1.131439,1.107677,1.11887,1.08655,1.081972,1.094613,1.125778,1.145564,1.15845,1.143243,1.133955,1.136516,1.159036,1.167262,1.16979,1.14756,1.145504,1.157739,1.161041,1.139729,1.156609,1.169878,1.154877,1.184642,1.170741,1.168965,1.173995,1.171165]},{"id":"quality100","total":0.1074030753,"drawdown":-0.2783421188,"vol":0.2109420757,"n":100,"count":8,"trade":"2026-10-08","name":"500盈利100","about":"中证500内按净资产收益率代理值选样","kind":"风格","code":"DJ109","nav":[1.0,0.978594,0.976542,0.991486,0.999596,1.005508,1.005922,1.00624,1.015766,1.021378,1.036634,1.035702,1.02083,0.985699,0.975233,0.985291,0.991454,1.000283,1.00961,0.999588,1.014769,1.026612,0.998826,1.005019,1.025233,1.033085,1.04626,1.07346,1.055391,1.076505,1.09772,1.132676,1.163497,1.134949,1.195916,1.195307,1.233528,1.242871,1.188969,1.214905,1.217024,1.224104,1.210781,1.152566,1.178122,1.197029,1.208395,1.217478,1.247628,1.289618,1.309849,1.348509,1.374122,1.328689,1.340223,1.367615,1.318967,1.337477,1.292826,1.241798,1.251078,1.259242,1.293812,1.281774,1.272113,1.326271,1.323491,1.336188,1.296624,1.263188,1.30534,1.308393,1.350266,1.297361,1.277448,1.245203,1.248036,1.281323,1.302036,1.28717,1.269659,1.248387,1.256636,1.229655,1.246785,1.184125,1.11148,1.090778,1.066598,1.131621,1.093982,1.057577,0.998807,1.091416,1.106416,1.107403]},{"id":"momentum80","total":-0.0078504687,"drawdown":-0.4892360214,"vol":0.3696689236,"n":80,"count":24,"trade":"2026-12-01","name":"800动量80","about":"中证800内按中期动量选样，跳过近 20 日","kind":"风格","code":"DJ110","nav":[1.0,0.937971,0.971182,0.970616,1.012318,1.055434,1.069185,1.108186,1.109479,1.07154,1.086927,1.049301,1.029551,0.991422,0.979433,0.988623,1.028243,1.028956,1.014603,0.987304,1.020404,1.017673,0.996217,1.018572,1.028923,1.020198,1.04876,1.062648,1.061791,1.078115,1.093333,1.129851,1.188746,1.139959,1.214819,1.20596,1.206528,1.200523,1.131888,1.190958,1.20423,1.197769,1.138267,1.062142,1.125549,1.138437,1.161099,1.142859,1.232062,1.274106,1.294424,1.342345,1.421562,1.371767,1.355117,1.405158,1.356977,1.378748,1.323946,1.260925,1.25266,1.293892,1.349054,1.375027,1.385927,1.478858,1.442271,1.434127,1.368005,1.384475,1.444736,1.563899,1.584583,1.399243,1.338508,1.230751,1.131074,1.211341,1.303418,1.258581,1.234337,1.24245,1.237918,1.262842,1.283714,1.147192,1.04075,0.989319,0.921057,0.934638,0.941111,0.882592,0.831877,0.97793,0.992247,0.99215]},{"id":"active100","total":-0.1202571895,"drawdown":-0.5687762312,"vol":0.389796856,"n":100,"count":24,"trade":"2026-12-01","name":"成交活跃100","about":"沪深非风险警示股按近 20 日平均成交额选样","kind":"全市场","code":"DJ111","nav":[1.0,0.962523,1.002861,1.020662,1.046948,1.083536,1.1055,1.120032,1.11645,1.063515,1.070681,1.002196,0.970243,0.917643,0.91127,0.927983,0.981218,0.994679,0.975139,0.948382,0.979343,0.984313,0.979478,1.010071,1.012178,1.034167,1.066799,1.070771,1.077313,1.090753,1.143552,1.198376,1.30689,1.216025,1.296601,1.335746,1.356861,1.323071,1.239105,1.318383,1.320122,1.311185,1.267498,1.192086,1.240133,1.239038,1.26922,1.24262,1.331425,1.383489,1.445593,1.376753,1.422272,1.413216,1.38229,1.407839,1.37433,1.402069,1.347642,1.29654,1.284726,1.339876,1.402833,1.465919,1.454777,1.593023,1.562815,1.574005,1.520003,1.531126,1.640132,1.794569,1.815197,1.580438,1.508884,1.350649,1.242181,1.297389,1.381764,1.328814,1.303118,1.297863,1.31643,1.34144,1.366179,1.189485,1.068871,1.0143,0.926894,0.925094,0.938749,0.839752,0.802971,0.935323,0.901638,0.879743]},{"id":"maotai30","total":-0.1577929403,"drawdown":-0.3266633776,"vol":0.2012235966,"n":30,"count":8,"trade":"2026-10-08","name":"茅台近邻30","about":"季度重选贵州茅台的近邻，剔除参照股","kind":"关系","code":"DJ201","nav":[1.0,0.945847,0.947957,0.936589,0.9382,0.957751,0.948593,0.965093,0.953723,0.963878,0.972361,0.970072,0.97061,0.959179,0.955424,0.947919,0.949132,0.958428,0.945891,0.947186,0.932819,0.914448,0.890803,0.909309,0.918284,0.931209,0.928678,0.965485,0.933356,0.944171,0.952879,0.996322,0.999051,1.000978,1.02663,0.991895,0.974543,0.974194,0.983687,0.977518,0.984667,0.974103,1.002139,0.971782,0.970836,0.959764,0.948283,0.968889,0.968312,0.971044,0.964829,0.9547,0.916243,0.963966,0.952068,0.931093,0.884232,0.896985,0.898698,0.859642,0.865748,0.848731,0.859822,0.865985,0.859291,0.847783,0.819033,0.806172,0.811553,0.752926,0.749762,0.715084,0.721559,0.704595,0.748125,0.771931,0.774657,0.779381,0.791368,0.754174,0.761327,0.761239,0.768545,0.736297,0.753807,0.75303,0.762654,0.742721,0.756896,0.822231,0.792586,0.795225,0.766827,0.790136,0.848556,0.842207],"anchor":{"code":"600519.SH","raw":0.696048,"net":0.739107,"retention":0.771429},"rotations":[{"day":"2024-12-31","trade":"2025-01-02","retained":null,"added":0,"removed":0},{"day":"2025-03-31","trade":"2025-04-01","retained":0.5,"added":15,"removed":15},{"day":"2025-06-30","trade":"2025-07-01","retained":0.833333,"added":5,"removed":5},{"day":"2025-09-30","trade":"2025-10-09","retained":0.8,"added":6,"removed":6},{"day":"2025-12-31","trade":"2026-01-05","retained":0.766667,"added":7,"removed":7},{"day":"2026-03-31","trade":"2026-04-01","retained":0.866667,"added":4,"removed":4},{"day":"2026-06-30","trade":"2026-07-01","retained":0.833333,"added":5,"removed":5},{"day":"2026-09-30","trade":"2026-10-08","retained":0.8,"added":6,"removed":6}]},{"id":"asd30","total":0.0684971863,"drawdown":-0.3525885164,"vol":0.3234604535,"n":30,"count":8,"trade":"2026-10-08","name":"爱仕达近邻30","about":"季度重选爱仕达的近邻，剔除参照股","kind":"关系","code":"DJ202","nav":[1.0,0.981876,1.018331,0.998448,1.040016,1.100289,1.113742,1.130222,1.122299,1.11462,1.13994,1.109634,1.049941,0.959807,0.958664,1.02998,1.148422,1.166432,1.134591,1.1105,1.101527,1.1053,1.061375,1.096213,1.08967,1.072496,1.134084,1.146274,1.133545,1.238789,1.242536,1.291891,1.288905,1.245444,1.355687,1.423155,1.370559,1.353896,1.265131,1.333334,1.340025,1.339171,1.330572,1.268302,1.304346,1.325593,1.290407,1.272004,1.346982,1.40893,1.430549,1.435914,1.422756,1.358093,1.383415,1.385423,1.260271,1.316833,1.267758,1.187706,1.187055,1.177592,1.203857,1.201814,1.220914,1.253367,1.304687,1.252876,1.16735,1.154868,1.130084,1.108979,1.111774,1.081333,1.064929,0.971642,1.029445,1.120167,1.146019,1.082612,1.12715,1.169176,1.139295,1.087586,1.149541,1.122793,1.09799,1.121487,1.142979,1.163355,1.180728,0.994858,0.984042,1.049319,1.048896,1.068497],"anchor":{"code":"002403.SZ","raw":0.601257,"net":0.283173,"retention":0.285714},"rotations":[{"day":"2024-12-31","trade":"2025-01-02","retained":null,"added":0,"removed":0},{"day":"2025-03-31","trade":"2025-04-01","retained":0.266667,"added":22,"removed":22},{"day":"2025-06-30","trade":"2025-07-01","retained":0.466667,"added":16,"removed":16},{"day":"2025-09-30","trade":"2025-10-09","retained":0.433333,"added":17,"removed":17},{"day":"2025-12-31","trade":"2026-01-05","retained":0.233333,"added":23,"removed":23},{"day":"2026-03-31","trade":"2026-04-01","retained":0.266667,"added":22,"removed":22},{"day":"2026-06-30","trade":"2026-07-01","retained":0.266667,"added":22,"removed":22},{"day":"2026-09-30","trade":"2026-10-08","retained":0.066667,"added":28,"removed":28}]}]}))
const data=f=>{
 if(!cache.has(f))cache.set(f,fetch('data/'+f+'.json').then(r=>{if(!r.ok)throw Error('读取失败');return r.json()}).catch(e=>{cache.delete(f);throw e}))
 return cache.get(f)
}
let u, revision=0, renderPlot, trial, allocationView=''
const stock=i=>u.stocks[i], name=i=>esc(stock(i)[1]), short=i=>stock(i)[0].slice(0,6)
const idx=c=>u.stocks.findIndex(x=>x[0]===c||x[0].slice(0,6)===c)
const ref=c=>{const i=idx(c);return i<0?esc(c):name(i)}
const go=(p,query={})=>{let s='#'+p+(Object.keys(query).length?'?'+new URLSearchParams(query):'');if(location.hash===s)route();else location.hash=s}
const on=(sel,fn)=>{document.querySelectorAll(sel).forEach(el=>el.onclick=()=>fn(el))}
const tabs=(pairs,sel,action,label='选择母指数')=>`<div class="tabs" role="group" aria-label="${label}">${pairs.map(([id,n])=>`<button data-${action}="${id}" class="${sel===id?'on':''}" aria-pressed="${sel===id}">${n}</button>`).join('')}</div>`
function switchView(action,fn){
 on('[data-'+action+']',button=>{
   const value=button.dataset[action]
   button.parentElement.querySelectorAll('button').forEach(b=>{
     b.setAttribute('aria-pressed',String(b===button));b.classList.toggle('on',b===button)
   })
   fn(value)
 })
}
// Keep page-specific logic out of the landing page's critical path.
const modules=new Map()
function acquire(name){
 if(!name)return Promise.resolve()
 if(!modules.has(name))modules.set(name,new Promise((ok,fail)=>{
  const el=document.createElement('script')
  el.onload=()=>ok()
  el.onerror=()=>{el.remove();modules.delete(name);fail(Error('Cannot load '+name))}
  el.src=name+'.js?v=20.2'
  document.head.append(el)
 }))
 return modules.get(name)
}
function directory(){return data('universe').then(d=>{u=d;return d.stocks})}
function lookup(el,{stocks,hero=false,onPick}){
 const normalize=q=>q.trim().normalize('NFKC').toUpperCase()
 let list=[],active=0,shown=false,loading,db
 el.innerHTML=`<form class="find" role="search"><svg class="loupe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5.1 5.1"/></svg>
 <input type="search" id="find" aria-label="搜索股票名称或代码" role="combobox" aria-autocomplete="list" aria-controls="picks" aria-expanded="false" autocomplete="off" spellcheck="false" placeholder="${hero?'输入 A 股简称或证券代码':'搜索股票名称或代码'}">${hero?'<button type="submit" class="query">查询</button>':''}
 <div id="picks" role="listbox" hidden aria-label="证券匹配"></div></form>`
 const form=el.querySelector('form'),field=form.querySelector('input'),menu=form.querySelector('#picks')
 const set=l=>{db=l.map(([c,n])=>[c,n,normalize(n)])}
 if(stocks)set(stocks)
 function ready(){
  if(db)return Promise.resolve(true)
  if(!loading)loading=directory().then(rows=>{set(rows);if(shown)update();return true}).catch(()=>{
   loading=null
   if(shown){menu.hidden=false;menu.innerHTML='<span>未能加载股票列表，请点击查询重试</span>'}
   return false
  })
  return loading
 }
 function select(i){
  active=i
  const choices=menu.querySelectorAll('button')
  choices.forEach((a,j)=>a.setAttribute('aria-selected',String(i===j)))
  const item=choices[i]
  if(!item){field.removeAttribute('aria-activedescendant');return}
  field.setAttribute('aria-activedescendant',item.id)
  if(item.offsetTop<menu.scrollTop)menu.scrollTop=item.offsetTop
  if(item.offsetTop+item.offsetHeight>menu.scrollTop+menu.clientHeight)menu.scrollTop=item.offsetTop+item.offsetHeight-menu.clientHeight
 }
 function close(){shown=false;menu.hidden=true;field.setAttribute('aria-expanded','false');field.removeAttribute('aria-activedescendant');active=0}
 function pick(i){
  if(!list[i])return
  const code=list[i][0];field.value='';close();onPick(code)
 }
 function update(){
  const q=normalize(field.value);shown=true
  if(!q){close();list=[];return}
  field.setAttribute('aria-expanded','true');menu.hidden=false
  if(!db){menu.innerHTML='<span>正在读取股票列表…</span>';ready();return}
  list=db.filter(([code,_,name])=>code.includes(q)||name.includes(q)).slice(0,9)
  menu.innerHTML=list.map(([c,n],j)=>`<button type="button" id="symbol-${j}" role="option" tabindex="-1"><b>${esc(n)}</b><small>${esc(c)}</small></button>`).join('')||'<span>本期可比名单中未找到该股票</span>'
  menu.querySelectorAll('button').forEach((b,j)=>{b.onmousemove=()=>select(j);b.onmousedown=e=>e.preventDefault();b.onclick=()=>pick(j)})
  select(0)
 }
 field.onfocus=()=>{ready();update()};field.oninput=update
 form.onfocusout=e=>{if(!form.contains(e.relatedTarget))close()}
 field.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){e.preventDefault();if(shown)close();else field.value='';return}
  if(!list.length||!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  if(!shown)update();else select((active+(e.key==='ArrowDown'?1:-1)+list.length)%list.length)
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const q=field.value
  if(!normalize(q)){field.focus();return}
  if(!shown)update()
  if(await ready()&&el.isConnected&&field.value===q&&shown)pick(active)
 }
}

function bindSearch(hero=false){
 lookup($('#lookup'),{stocks:u?.stocks,hero,onPick:s=>go('network',{q:s.slice(0,6)})})
}
async function network(params,id){
 let i=idx(params.get('q'))
 if(i<0){app.innerHTML=`<div class="state">本期没有该公司记录。<a href="#network">返回图谱</a></div>`;return}
 const frame=await data('network-'+String(Math.floor(i/u.step)).padStart(2,'0'))
 if(id!==revision)return
 let rows=frame[i%u.step].map(([n,b,d,...local],j)=>({n,b,d:d/1e7,k:j+1,x:local.map(t=>t/1e6)}))
 let pick=rows.find(o=>short(o.n)===params.get('peer'))||rows[0]
 const outside=params.has('peer')&&short(pick.n)!==params.get('peer')
 rememberStock('network',short(i),new URLSearchParams({q:short(i),peer:short(pick.n)}))
 if(trial?.company!==i)trial={company:i,w:u.weights.slice(),mode:'graph'}
 let w=trial.w.slice()
 app.innerHTML=`<div class="line"><div class="tools">${lineTitle('关系图谱<span class="identity">'+name(i)+' <span class="ticker">'+stock(i)[0]+'</span>'+starButton(i)+'</span>',guidance.network)}</div>
 <div class="tools">
 <div id="lookup"></div></div></div>
 <div class="spread netDesk"><section class="map">
 <div class="row shelf">${tabs([['graph','关系图'],['list','近邻排名']],'graph','mode','查看近邻')}<button id="csv">导出对照</button></div>
 <div id="stage"><div class="graph" id="map"></div>
 <div class="end"><div class="legend"><span><i></i>双向前十 ${rows.filter(r=>r.b<=10).length} 家</span><span><i class="dotted"></i>单向前十</span></div><span id="rankHint">沿圆周按学习名次排列</span></div></div>
 <div id="list" hidden><div id="near"></div><p class="smallprint">原名次基于全市场，试调只在这十家内重排。点选公司查看贡献。</p></div>
 </section><section class="inspector">
 <div class="row"><h2 id="pair"></h2><button class="flat" id="follow"></button></div>
 <div id="numbers"></div>${outside?'<p class="sub" id="outside">指定股票未入前十，当前展示第一近邻。</p>':''}
 <div class="row tune"><h3>距离拆解</h3><button class="flat" id="reset">恢复学习权重</button></div>
 <div class="weight whead"><span>信息类别</span><span>相对权重</span><span>占比</span><span>贡献</span></div>
 <div class="weights">${u.groups.map((g,j)=>`<label class="weight"><span>${g}</span><input aria-label="${g}权重" type="range" min="0" max="10000" value="${Math.round(w[j]*10000)}" data-w="${j}"><span id="w${j}"></span><span id="g${j}"></span></label>`).join('')}</div>
 <div id="detail"></div><div class="pvRail"><a href="${stockUrl('pricing',short(i))}">比较${name(i)}与近邻的定价 →</a></div></section></div>`
 bindSearch();bindStars()
 switchView('mode',key=>{
   trial.mode=key
   $('#stage').hidden=key!=='graph'
   $('#list').hidden=key!=='list'
 })
 $('#follow').onclick=()=>go('network',{q:short(pick.n)})
 let sorted
 $('#csv').onclick=()=>{
   const lines=[['中心公司','近邻公司','原始名次','反向名次','原距离','组内试排名','试调距离',...u.groups],...sorted.map((r,j)=>[stock(i)[0],stock(r.n)[0],r.k,r.b,r.d,j+1,fmt(r.now,6),...w.map(v=>fmt(v/w.reduce((a,b)=>a+b),6))])]
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(l=>l.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='洞见-'+short(i)+'-近邻.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 const draw=()=>{
   function xy(k,rx,ry){
     const angle=k*Math.PI/5
     return [50+rx*Math.sin(angle),50-ry*Math.cos(angle)]
   }
   $('#map').innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    ${[.45,1].map(f=>`<ellipse vector-effect="non-scaling-stroke" cx="50" cy="50" rx="${28*f}" ry="${32*f}" fill="none" stroke="#deebf5"/>`).join('')}
    ${rows.map((r,k)=>{let [x,y]=xy(k,28,32);return `<line data-edge="${r.k}" vector-effect="non-scaling-stroke" x1="50" y1="50" x2="${x}" y2="${y}" stroke="${r.b<=10?'#7598c3':'#a1b6cd'}" stroke-width="1.3" stroke-dasharray="${r.b<=10?'none':'5 4'}"/>`}).join('')}</svg>
    <div class="node core">${name(i)}<small>${short(i)}</small></div>
    ${rows.map((r,k)=>{
      const [x,y]=xy(k,28,32)
      const side=k===0?'north':k===5?'south':k>5?'west':'east'
      return `<button class="node ${side} ${r===pick?'active':''}" data-pick="${r.k}" aria-pressed="${r===pick}" style="left:${x}%;top:${y}%"><b>${r.k}</b><span>${name(r.n)}</span></button>`}).join('')}`
   on('.node[data-pick]',el=>select(+el.dataset.pick))
 }
 function select(k){
    pick=rows[k-1];$('#outside')?.remove();rememberStock('network',short(i),new URLSearchParams({q:short(i),peer:short(pick.n)}));history.replaceState(null,'','#network?q='+short(i)+'&peer='+short(pick.n));show()
 }
 function show(){
    document.querySelectorAll('[data-pick]').forEach(node=>{
      const k=+node.dataset.pick,active=k===pick.k
      node.setAttribute('aria-pressed',String(active))
      node.classList.toggle('active',active)
      $('#map [data-edge="'+k+'"]').classList.toggle('active',active)
    })
    trial.w=w.slice()
    const sum=w.reduce((a,b)=>a+b),norm=w.map(v=>v/sum),changed=w.some((v,j)=>v!==u.weights[j])
    document.querySelectorAll('[data-w]').forEach((el,j)=>{
      el.style.setProperty('--fill',el.value/100+'%')
      el.setAttribute('aria-valuetext',pct(el.value/10000,2)+'，归一化占比 '+pct(norm[j],1))
    })
    $('#reset').disabled=!changed
    for(const r of rows)r.now=changed?Math.sqrt(Math.max(0,2-2*norm.reduce((s,a,j)=>s+a*r.x[j],0))):r.d
    sorted=rows.slice().sort((a,b)=>a.now-b.now||a.k-b.k)
    const vals=norm.map((v,j)=>v*pick.x[j]),strong=vals.indexOf(Math.max(...vals)),pos=sorted.indexOf(pick)+1
    sorted.forEach((r,j)=>{
      const el=$('[data-pick="'+r.k+'"]')
      el.querySelector('b').textContent=changed?j+1:r.k
      el.setAttribute('aria-label',stock(r.n)[1]+'，原第 '+r.k+' 名'+(changed?'，试调第 '+(j+1)+' 名':''))
    })
    $('#rankHint').textContent=changed?'数字为试排名，位置按原名次':'数字为学习名次，线长不代表距离'
    $('#pair').innerHTML=`${name(i)} <span class="sub">与</span> ${name(pick.n)}`
    $('#numbers').innerHTML=metrics([['学习距离',fmt(pick.d,4)],['原名次 / 反向',pick.k+' / '+pick.b],['试调距离',fmt(pick.now,4),'gain']])
    vals.forEach((v,j)=>{$('#w'+j).textContent=pct(norm[j],1);const el=$('#g'+j);el.textContent=signed(v,3);el.className=v>0?'gain':v<0?'loss':'sub'})
    $('#detail').innerHTML=`<b>${pick.b<=10?'双向近邻':'单向近邻'}</b>　${vals[strong]>0?u.groups[strong]+'对拉近距离的贡献最大。':'当前没有正向贡献。'}${changed?'试调后排第 '+pos+'，仅比较原有十家近邻。':'正值拉近，负值拉远。拖动滑块可查看组内排名变化。'}`
    $('#follow').textContent='切换中心'
    $('#follow').title='以'+stock(pick.n)[1]+'为中心查看'
    const top=$('#near .tablewrap')?.scrollTop||0
    const horizontal=$('#near .tablewrap')?.scrollLeft||0
    const key=$('#near button:focus')?.closest('tr')?.dataset.sel
    $('#near').innerHTML=table(['公司 / 代码','原名次','反向','关系','学习距离','试调距离','试排名'],sorted.map((r,j)=>`<tr class="click ${r===pick?'selected':''}" data-sel="${r.k}"><td><button aria-pressed="${r===pick}">${name(r.n)}</button><small>${short(r.n)}</small></td><td>${r.k}</td><td>${r.b}</td><td>${r.b<=10?'双向':'单向'}</td><td>${fmt(r.d,4)}</td><td>${fmt(r.now,4)}</td><td>${j+1}</td></tr>`).join(''))
    $('#near .tablewrap').scrollTop=top
    $('#near .tablewrap').scrollLeft=horizontal
    if(key)$('#near [data-sel="'+key+'"] button').focus({preventScroll:true})
    on('[data-sel]',el=>{
      select(+el.dataset.sel)
      const r=$('#pair').getBoundingClientRect()
      if(innerWidth<921&&(r.top<58||r.bottom>innerHeight))$('#pair').scrollIntoView({block:'start',behavior:motion()?'smooth':'auto'})
    })
 }
 document.querySelectorAll('[data-w]').forEach(el=>el.oninput=()=>{
    let j=+el.dataset.w;w[j]=+el.value/10000
    if(!w.some(t=>t>0)){el.value=1;w[j]=.0001}
    show()
 })
 $('#reset').onclick=()=>{w=u.weights.slice();document.querySelectorAll('[data-w]').forEach((el,j)=>el.value=Math.round(10000*w[j]));show()}
 function trace(k,over){
   for(const target of ['edge','pick','sel'])document.querySelector('[data-'+target+'="'+k+'"]')?.classList.toggle('traced',over)
 }
 for(const box of [$('#map'),$('#near')]){
   for(const event of ['pointerover','pointerout','focusin','focusout'])box.addEventListener(event,e=>{
     const el=e.target.closest('[data-pick],[data-sel]')
     if(!el||el.contains(e.relatedTarget))return
     trace(el.dataset.pick||el.dataset.sel,event==='pointerover'||event==='focusin')
   })
 }
 $('#map').onkeydown=e=>{
   const k=+e.target.dataset.pick
   if(!k||!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key))return
   e.preventDefault()
   const next=(k+(e.key==='ArrowRight'||e.key==='ArrowDown'?10:8))%10+1
   $('[data-pick="'+next+'"]').focus({preventScroll:true})
 }
 draw();show()
 if(trial.mode==='list')$('[data-mode=list]').click()
}

const palette=['#1764dc','#da8720','#0b9774','#8a61bb']
function plot(dates,lines,format,subtitle='',onRead){
 const el=$('#chart'),W=Math.max(330,el.clientWidth),H=W>650?285:235,L=64,T=22,R=13,B=H-37
 const values=lines.flatMap(line=>line[1]).filter(Number.isFinite)
 let lo=Math.min(...values),hi=Math.max(...values),pad=(hi-lo)*.12||.05
 lo-=pad;hi+=pad
 const x=i=>L+i*(W-L-R)/(dates.length-1),y=v=>B-(v-lo)*(B-T)/(hi-lo)
 const grid=Array.from({length:5},(_,i)=>{let v=lo+i*(hi-lo)/4;return `<path d="M${L} ${y(v)}H${W-R}" stroke="#e5ebf4"/><text x="${L-7}" y="${y(v)+5}" text-anchor="end">${format(v,true)}</text>`}).join('')
 const cnt=W<540?3:5
 const axis=Array.from({length:cnt},(_,k)=>{let i=Math.round(k*(dates.length-1)/(cnt-1));return `<text x="${x(i)}" y="${H-6}" text-anchor="${!k?'start':k===cnt-1?'end':'middle'}">${dates[i].slice(0,7)}</text>`}).join('')
 el.innerHTML=`<div class="legend">${lines.map(([label,ar],j)=>`<span class="keyline"><i style="background:${palette[j]}"></i>${label} <b>${format(ar.at(-1))}</b></span>`).join('')}</div>
 <div class="plot" tabindex="0" aria-label="走势图，可按左右方向键查看日期"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${lines.map(l=>l[0]).join('与')}走势图">${grid}${axis}
 ${lo<=0&&hi>=0?`<path d="M${L} ${y(0)}H${W-R}" stroke="#bccbdc" stroke-dasharray="3 4"/>`:''}
 ${lines.map(([,ar],j)=>`<polyline fill="none" stroke="${palette[j]}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" points="${ar.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>`).join('')}
 <g id="cross"></g></svg><div class="tip"></div></div><small>${subtitle}</small>`
 let k=dates.length-1
 const svg=el.querySelector('svg'),tip=el.querySelector('.tip'),box=el.querySelector('.plot')
 const read=i=>{
  k=Math.max(0,Math.min(dates.length-1,i))
  onRead?.(k)
  $('#cross').innerHTML=`<path d="M${x(k)} ${T}V${B}" stroke="#90a9c9" stroke-dasharray="3 3"/>`+lines.map(([,ar],j)=>`<circle cx="${x(k)}" cy="${y(ar[k])}" r="4" fill="${palette[j]}" stroke="white"/>`).join('')
  tip.innerHTML=`<b>${dates[k]}</b>`+lines.map(([name,ar],j)=>`<div><i style="background:${palette[j]}"></i>${name}<strong>${format(ar[k])}</strong></div>`).join('')
  tip.style.display='block';tip.style.left=(x(k)<W*.55?'auto':'8px');tip.style.right=x(k)<W*.55?'8px':'auto'
 }
 svg.onpointermove=svg.onpointerdown=e=>{const t=svg.getBoundingClientRect();read(Math.round(((e.clientX-t.left)*W/t.width-L)/(W-R-L)*(dates.length-1)))}
 box.onfocus=()=>read(k)
 box.onkeydown=e=>{
   if(e.key==='Escape'){box.blur();return}
   const i={ArrowLeft:k-1,ArrowRight:k+1,Home:0,End:dates.length-1}[e.key]
   if(i!=null){e.preventDefault();read(i)}
 }
 box.onblur=()=>{onRead?.(null);tip.style.display='none';el.querySelector('#cross').innerHTML=''}
 box.onpointerleave=e=>{if(e.pointerType!=='touch')box.onblur()}
}
async function historyPage(params,id){
 if(params.has('monthly')&&!params.has('peer')){
   const saved=(await data('history')).find(t=>t.a.slice(0,6)===params.get('q'))
   if(id!==revision)return
   if(saved)params.set('peer',saved.b.slice(0,6))
 }
 return pairDesk(params,id)
}
async function indices(params,id){
 const prev=$('.library .tablewrap'), from=prev?.scrollTop
 const focused=prev?.contains(document.activeElement)
 const lib=await data('indices');if(id!==revision)return
 const items=lib.items,r=items.find(v=>v.id===params.get('key'))||items[0]
 currentIndex=r.id;indexViews.set(currentIndex,new URLSearchParams({key:r.id,...(params.has('compare')?{compare:params.get('compare')}:{})}).toString())
 const family=v=>v.nav?'custom':'public'
 const scope=prev?$('.library [data-scope].on').dataset.scope:'all'
 const filter=scope==='all'||scope===family(r)?scope:'all'
 const ordered=items.slice()
 let sortKey=prev?.dataset.order||'', direction=Number(prev?.dataset.dir)||-1
 const mother=r.id.replace(/^eq/,'')
 if(currentAllocation.key!==r.id)currentAllocation={...currentAllocation,key:r.id,basis:r.nav?'index':r.id.startsWith('eq')||currentAllocation.basis==='index'?'equal':currentAllocation.basis}
 updateNav()
 app.innerHTML=`<div class="line"><div class="tools">${lineTitle("指数库",guidance.indices)}</div><select aria-label="选择指数" id="choose">${opts(items.map(v=>[v.id,v.name]),r.id)}</select></div>
 <div class="spread library"><section class="quotes"><div class="row shelf">${tabs([['all','全部'],['public','公开指数'],['custom','自编指数']],filter,'scope','指数类别')}<span class="sub" id="count"></span></div>
 ${table(['指数','类别','数量','<button data-order="total">累计收益</button>','<button data-order="drawdown">最大回撤</button>'],ordered.map(v=>`<tr class="click ${r===v?'selected':''}" aria-selected="${r===v}" data-index="${v.id}"><td><button>${v.name}</button><small>${v.code}</small></td><td>${v.kind}</td><td>${v.n}</td><td class="${tone(v.total)}">${pct(v.total)}</td><td>${pct(v.drawdown,1)}</td></tr>`).join(''))}<p class="smallprint">2025-01-02 至 2026-12-11</p></section>
 <section class="instrument"><div class="row"><div class="tools"><h2>${r.name}</h2><span class="tag">${r.nav?'自编规则':'公开指数'}</span></div>${r.nav?`<label class="inlineLabel">对比<select id="compare" aria-label="叠加对比"><option value="">不叠加</option>${opts(items.filter(v=>v.nav&&v!==r).map(v=>[v.id,v.name]),params.get('compare')||'')}</select></label>`:''}</div>
 <p class="sub">${r.about}</p>
 ${metrics([['累计收益',pct(r.total),tone(r.total)],['最大回撤',pct(r.drawdown)],['年化波动',pct(r.vol)]])}
 <div id="chart"></div>
 ${r.anchor?`<div class="anchorRow">参照股 <b>${ref(r.anchor.code)}</b>　<a href="#network?q=${r.anchor.code.slice(0,6)}">打开图谱</a>
 ${metrics([['日收益相关',fmt(r.anchor.raw)],['去市场相关',fmt(r.anchor.net)],['调样平均保留',pct(r.anchor.retention,1)]])}
 参照股不纳入指数。按季度从当时合格的公司中选出 30 只等权配置。首次选样使用当时可用的 60 日相关。</div>`:''}
 ${!r.nav?`<div class="benchmark"><div class="row"><h3>公开指数区间收益</h3><small>同期对照</small></div>
 ${items.filter(t=>!t.nav).sort((a,b)=>b.total-a.total).map(v=>`<button data-jump="${v.id}" aria-pressed="${v.id===r.id}"><span>${v.name}</span><i style="width:${v.total*500}%"></i><b>${pct(v.total)}</b></button>`).join('')}</div><div class="smallprint">公开基准仅展示区间汇总，不提供历史点位。增强实验采用${refIndex(mother)}的成分股，起始权重${currentAllocation.basis==='equal'?'为等权':'按流通市值近似'}，与公开指数口径有别。</div><a class="full" href="#allocation?${new URLSearchParams(currentAllocation)}">用${r.name}做指数增强 →</a>`:`<a class="full" href="#allocation?${new URLSearchParams(currentAllocation)}">用${r.name}做指数增强 →</a>`}
 <div class="sub section">最近调样生效日　${r.trade}　·　区间内共 ${r.count} 期</div>
 ${r.rotations?`<details class="rotations"><summary>调样记录　·　每期 30 家</summary>${table(['信号日','生效日','保留比例','新进','移出'],r.rotations.slice().reverse().map(f=>`<tr><td>${f.day}</td><td>${f.trade}</td><td>${pct(f.retained,1)}</td><td>${f.added}</td><td>${f.removed}</td></tr>`).join(''))}</details>`:''}
 </section></div>`
 const viewport=$('.library .tablewrap'),sel=viewport.querySelector('.selected')
 function showFamily(key){
   let n=0
   viewport.querySelectorAll('tr[data-index]').forEach(tr=>{
     tr.hidden=key!=='all'&&family(items.find(v=>v.id===tr.dataset.index))!==key
     if(!tr.hidden)n++
   })
   $('#count').textContent=n+' 条'
   viewport.scrollTop=0
 }
 function order(key,dir){
   sortKey=key;direction=dir
   viewport.dataset.order=key;viewport.dataset.dir=String(dir)
   document.querySelectorAll('[data-order]').forEach(b=>b.parentElement.setAttribute('aria-sort',key===b.dataset.order?dir===1?'ascending':'descending':'none'))
   if(key)ordered.sort((a,b)=>dir*(a[key]-b[key]))
   for(const v of ordered)viewport.querySelector('tbody').append(viewport.querySelector('[data-index="'+v.id+'"]'))
   viewport.scrollTop=0
 }
 order(sortKey,direction);showFamily(filter)
 switchView('scope',showFamily)
 on('[data-order]',b=>order(b.dataset.order,b.dataset.order===sortKey?-direction:-1))
 on('[data-jump]',el=>go('indices',{key:el.dataset.jump}))
 if(from!=null)viewport.scrollTop=from
 const bounds=viewport.getBoundingClientRect(), row=sel.getBoundingClientRect()
 if(row.top<bounds.top+36||row.bottom>bounds.bottom)
   viewport.scrollTop+=row.top-bounds.top-(viewport.clientHeight-row.height)/2
 if(focused)sel.querySelector('button').focus({preventScroll:true})
 on('[data-index]',el=>go('indices',{key:el.dataset.index}))
 $('#choose').onchange=e=>go('indices',{key:e.target.value})
 if(r.nav){
   renderPlot=()=>{
     const series=[r,items.find(v=>v.id===$('#compare').value)].filter(Boolean)
     plot(lib.dates,series.map(v=>[v.name,v.nav.map(n=>n-1)]),(v,axis)=>pct(v,axis?0:2),'理论累计收益，未扣交易费用。曲线每五个交易日取一点，指标按日计算。')
   }
   $('#compare').onchange=()=>{
     const next=new URLSearchParams({key:r.id,compare:$('#compare').value})
     history.replaceState(null,'','#indices?'+next)
     indexViews.set(r.id,next.toString());updateNav();renderPlot()
   };renderPlot()
 }
}

async function allocation(params,id){
 if(params.get('mode')!=='study'||!['300','500','50','800'].includes(params.get('key')))return PlanDesk.screen(params,id)
 const back=new URLSearchParams(params)
 back.delete('mode')
 const ds=await data('allocation')
 if(id!==revision)return
 const choices=[['300','沪深300'],['500','中证500'],['50','上证50'],['800','中证800']]
 const q=ds.find(d=>d.index===(params.get('key')||'300')&&d.basis===(params.get('basis')||'equal'))||ds[0]
 currentAllocation={...Object.fromEntries(back),key:q.index,basis:q.basis}
 allocationView=params.get('curve')==='both'?'both':''
 if(!currentIndex||/^(eq)?[0-9]+$/.test(currentIndex)&&!(currentIndex==='eq'+q.index&&q.basis==='equal'))currentIndex=q.index
 updateNav()
 const labels={signal:'仅近邻信号',both:'信号与调仓',plain:'两项关闭',allocation:'仅关系调仓'}
 const s=q.paths.signal,b=q.paths.both,months=q.months.slice(0,-1)
 app.innerHTML=`<div class="line"><div class="tools">${lineTitle("原四组检验","固定为均衡配比，个股相对偏离上限 50%，调仓强度 100%，本金 1 亿元。")}<a id="backToPlan" href="#allocation?${esc(back.toString())}">返回组合设置</a></div><div class="tools">${tabs(choices,q.index,'base')}<select id="basis" aria-label="起始权重">${opts([['equal','成分等权'],['float','流通市值近似']],q.basis)}</select></div></div>
 <div class="spread impact"><section><div class="row"><h2>关系调仓的增量</h2>
 ${tabs([['spread','收益差'],['both','累计收益']],params.get('curve')==='both'?'both':'spread','curve','图表指标')}</div>
 <div id="chart"></div></section>
 <aside class="readout"><div class="row"><h2>调仓前后</h2><span class="sub">2025-01-02 至 2026-12-11</span></div>
 <div class="impactValue"><small>扣费累计收益变化</small><strong class="${tone(b.total-s.total)}">${bp(b.total-s.total)}</strong></div>
 <dl>${[['对指数跟踪误差变化',bp(b.tracking-s.tracking)],['收益改善月数',months.filter(r=>r.both>r.signal).length+' / '+months.length],['平均转移权重',pct(q.average.moved)],['公开基准收益',pct(q.benchmark)]].map(([l,v])=>`<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
 <p>固定近邻信号，在行业内调整相似股票的超配权重。1 bp 等于 0.01 个百分点。</p></aside></div>
 <div class="ledger"><div class="row shelf">${tabs([['paths','四组模拟'],['monthly','分月收益'],['rules','模拟口径']],'paths','study','模拟对照')}<a class="inlineLink" href="report.html">核验报告</a></div>
 <section id="paths">
 ${table(['组合','扣费累计收益','对基准的超额','对指数跟踪误差','对参照跟踪误差','双边换手','费用 / 初始资金'],['plain','signal','allocation','both'].map(k=>{let p=q.paths[k];return `<tr class="${k==='both'?'selected':''}"><td>${({plain:'基础四因子',signal:'加入近邻信号',allocation:'加入关系调仓',both:'信号与调仓'})[k]}</td><td class="${tone(p.total)}">${pct(p.total,4)}</td><td>${signed(100*(p.total-q.benchmark),3)} 个百分点</td><td>${pct(p.tracking,4)}</td><td>${pct(p.relativeTE,4)}</td><td>${fmt(p.turnover)} 倍</td><td>${pct(p.cost,3)}</td></tr>`}).join(''))}
 </section>
 <section id="rules" class="rules" hidden>
 <h3>1 亿元模拟组合</h3><p>其他四个因子的配比不变。相似股票同时超配时，在同行业内转移权重，维持主动投入不变。收益改善按 ${months.length} 个完整月份计算。</p>
 <p>同规则参照与策略使用相同的交易及成本假设。缺少公开指数逐期官方权重，仅可近似比较。对公开指数的年化跟踪误差从 ${pct(s.tracking,4)} 调整至 ${pct(b.tracking,4)}，对同规则参照从 ${pct(s.relativeTE,4)} 调整至 ${pct(b.relativeTE,4)}。</p>
 <p>单边佣金 1 bp，最低 5 元，过户费 0.1 bp，卖方印花税 5 bp，单边滑点 5 bp。单股上限为上日成交额的 1%。末日按收盘估值。</p></section>
 <section id="monthly" hidden><p class="smallprint">末月未完结，未计入改善月数。</p>${table(['月份','基准','仅信号','信号与调仓','调仓增量'],q.months.slice().reverse().map(r=>`<tr><td>${r.label}</td><td>${pct(r.benchmark)}</td><td>${pct(r.signal)}</td><td>${pct(r.both)}</td><td class="${tone(r.both-r.signal)}">${bp(r.both-r.signal)}</td></tr>`).join(''))}</section></div>`
 let curve=params.get('curve')==='both'?'both':'spread'
 const extra=()=>({mode:'study',...(curve==='both'?{curve}:{})})
 on('[data-base]',el=>go('allocation',{key:el.dataset.base,basis:q.basis,...extra()}))
 $('#basis').onchange=e=>go('allocation',{key:q.index,basis:e.target.value,...extra()})
 switchView('study',key=>{for(const k of ['paths','monthly','rules'])$('#'+k).hidden=key!==k})
 switchView('curve',key=>{
   curve=key;allocationView=key==='both'?'both':'';updateNav();history.replaceState(null,'','#allocation?'+new URLSearchParams({key:q.index,basis:q.basis,...extra()}))
   renderPlot()
 })
 renderPlot=()=>{
   if(curve==='both')return plot(q.dates,['signal','both'].map(k=>[labels[k],q.nav[k].map(x=>x-1)]),(v,axis)=>pct(v,axis?0:2),'两条线接近时，可切换到收益差。每五个交易日取一点。')
   const gap=q.nav.both.map((n,j)=>j===q.nav.both.length-1?b.total-s.total:n-q.nav.signal[j])
   plot(q.dates,[['调仓后 − 调仓前',gap]],(v,axis)=>axis?fmt(v*1e4,1):bp(v),'两组扣费累计收益之差，单位为基点。正值代表调仓后收益更高。每五个交易日取一点。')
 }
 renderPlot()
}
function tour(){
 app.innerHTML=`<div class="line">${lineTitle("研究说明",guidance.tour)}<a href="report.html">图谱与指数 · 8 页附录</a></div><div class="manual"><aside aria-label="研究目录" id="toc"></aside><article class="article">
 <h2>一家公司，该和谁比较？</h2>
 <p>在<a href="#network">关系图谱</a>里搜索名称或六位代码。按 2026 年 12 月 11 日收盘时的学习距离，展示 5,212 家公司各自最接近的十家。实线表示互为前十，虚线表示仅单向入榜。节点按原始名次沿圆周排列，线长不代表距离。</p>
 <h2>手调权重时，什么会变？</h2>
 <p>模型把 41 组坐标归为六类。每组内积乘以归一化权重，得到页面上的贡献。距离等于 √(2 − 2 × 各组贡献之和)。距离越小，两家越像。两家共同缺失的信息不产生正贡献。调节滑块只在该股票原有十家近邻内重排，保留全市场原始名次。更换中心公司会恢复模型权重。市场认知与双股复盘始终使用冻结权重。</p>
 <h2>如何区分短期联动与定价变化？</h2>
 <p><a href="#recognition">关系变化</a>覆盖 5,212 家公司。月度视图使用双股复盘的 22 个月末，近期视图为截至 2026 年 12 月 11 日的 30 个交易日。逐期核对前十名单、相似度和近邻风格。模型有约七成权重来自价格轨迹，短期名单变动不能单独证明市场改变了估值依据。</p>
 <p><a href="#recognition?q=002403&panel=business">业务对照</a>先看收入构成，再比较股价与业务组的联动。业务样本不足时只列同行业。原双业务检验可在下方展开。<a href="#review?q=000333">收盘复盘</a>则固定期初名单，对比不同参照下的相对表现。前者看相关系数，后者看涨跌幅之差。</p>
 <p><a href="#recognition?q=000338&panel=weights">潍柴动力的电力设备估值权重</a>从 41.19% 增至 44.60%。其中 1.117 个百分点来自该业务自身，2.287 个百分点来自其余项目。短期股价联动增强，前十近邻数量差没有变化。仅凭这一家机构的调整，无法认定市场共识发生了变化。</p>
 <h2>找得准，能判断关系会变近吗？</h2>
 <p>2024 年末冻结权重，之后 22 个已兑现的信号月中，学习距离选出的近邻有 21 个月比原评分更同步。但距离变化预测单对股票后续相关变化的方向符合率仅 46.70%。<a href="#history">自选两只股票复盘</a>，区分长期相近和短期靠近。</p>
 <h2>如何发现异常折价？</h2>
 <p>打开<a href="#pricing">相对定价</a>，选择沪深全市场或三类指数。先固定期初近邻，再看本月落后多少、期初是否已有估值折价。点公司看价差如何形成、近邻是否同步、财报是否可比，或调整参照并查看过去一年常态。在条件检验里按当时的成员逐月重选。从指数范围进入组合试算，比较启用信号与保持中性的目标权重。近邻表格的手动选择仅适用于个股，无法用来证明过往可赚取收益。</p>
 <h2>加入关系调仓后，收益和风险如何变化？</h2>
 <p><a href="#indices">指数库</a>展示 7 条基准的区间统计和 13 条自编指数的理论走势。<a href="#allocation">指数增强</a>可以设置因子配比、调仓强度和本金，比较预设方案的扣费表现，导入持仓并导出目标清单。手动配比仅计算当期权重。相同选股信号下，沪深 300 成分等权方案启用调仓后跟踪误差略降，累计收益少了 34.43 个基点。</p>
 <h2>在线版的使用范围</h2>
 <p>本页面读取固定日期的计算结果，不接入实时行情。在线版可自选两只股票查看 22 个月的模型相似度、当月收益相关和随后 20 日去市场相关，也可比较近期 5、10、20 日表现。编制新指数、更新信号、重新训练和任意参数的历史交易仿真需要本地环境。部分补充试验使用过同一段历史，不能当作新样本验证。结果仅供课程研究。</p>
 <p><a href="https://github.com/tyoukan1994/pku_quantllm_homework/tree/main/final">查看计算方法和结果表</a></p></article></div>`
 const headings=[...app.querySelectorAll('.article h2')]
 const chapters=['近邻选择','权重与距离','市场认知','双股检验','相对定价','指数增强','使用范围']
 const focusChapter=n=>{
   document.querySelectorAll('[data-chapter]').forEach((el,j)=>el.setAttribute('aria-current',String(n===j)))
 }
 $('#toc').innerHTML=chapters.map((t,k)=>`<button data-chapter="${k}"><span>0${k+1}</span>${t}</button>`).join('')
 on('[data-chapter]',b=>{
   const k=Number(b.dataset.chapter)
   headings[k].scrollIntoView({block:'start',behavior:motion()?'smooth':'auto'})
   focusChapter(k)
   headings.forEach((h,i)=>h.classList.toggle('reading',i===k))
 })
 focusChapter(0)
}
function home(params,id){
 app.innerHTML=`<section class="hero">
  <div class="sky"></div><div class="front"><h1>洞见 · 股票关系研究</h1>
  <div id="lookup"></div>
  <div class="quick"><span>沪深 A 股　5,212 家</span><small>收盘快照　2026-12-11</small></div></div></section>
  <section id="marketBoard" aria-label="市场概览"><div class="boardLoading">正在读取市场概览…</div></section>`
 bindSearch(true)
 features(id).catch(()=>{if(id===revision)$('#marketBoard').innerHTML='<button id="reloadBanner">重新加载市场概览</button>';if($('#reloadBanner'))$('#reloadBanner').onclick=route})
}
const stockUrl=(target,code)=>'#'+target+'?'+(views.get(target+code)||'q='+code)
const studyPage=page=>params=>Studies.mount(app,page,params.toString(),u.stocks,stockUrl)
const pages={home:['首页',home],stocks:['股票池',universe],pricing:['相对定价',(...args)=>Pricing.page(...args)],recognition:['市场认知',studyPage('recognition')],review:['收盘复盘',studyPage('review')],network:['关系图谱',network],history:['双股复盘',historyPage],indices:['指数库',indices],allocation:['指数增强',allocation],tour:['研究说明',tour]}
const refIndex=k=>({'300':'沪深300','500':'中证500','50':'上证50','800':'中证800'})[k]
const views=new Map()
let currentCompany='',currentAllocation={key:'300',basis:'equal'},currentIndex='',active='home'
function rememberStock(page,code,params){
 if(!/^\d{6}$/.test(code)||code==='688798'||u&&idx(code)<0)return
 if(page!=='history'){if(currentCompany!==code)trial=null;currentCompany=code;recordVisit(code)}
 const next=new URLSearchParams({q:code})
 const allowed={pricing:['pool','g','n','date','w','portion','tilt','sec','min','state','lag','cheap','gap','reason'],recognition:['stage','line','panel','part','year','tab','span','at','style'],review:['span','rank','detail'],network:['peer'],history:['peer']}
 for(const key of allowed[page])if(params.has(key))next.set(key,params.get(key))
 views.set(page+code,next.toString())
 updateNav()
}
function lineTitle(title,tip){
 return `<div class="caption"><h1>${title}</h1><p>${tip}</p></div>`
}
function updateNav(page=active){
 active=page
 $('#navButton span').textContent=pages[page][0]
 document.querySelectorAll('#mainNav .family').forEach(el=>el.classList.remove('current'))
 document.querySelectorAll('#mainNav a').forEach(a=>{
   const target=a.hash.slice(1).split('?')[0]
   let link='#'+target
   if(currentCompany&&['network','recognition','review','history','pricing'].includes(target)){
     const saved=views.get(target+currentCompany)
     const usePeer=target==='history'&&page==='network'&&views.get('network'+currentCompany)
     link+='?'+(usePeer||saved||'q='+currentCompany)
   }else if(target==='history'&&lastPair)link+='?'+lastPair
   if(target==='pricing'&&page==='pricing'&&location.hash)link=location.hash
   if(target==='history'&&page==='history'&&location.hash)link=location.hash
   if(target==='indices'&&currentIndex) link+='?'+(indexViews.get(currentIndex)||'key='+currentIndex)
   if(target==='allocation'&&currentIndex)link+='?'+new URLSearchParams(currentAllocation)
   a.href=link
   a.classList.toggle('on',target===active)
   if(target===active){
     a.setAttribute('aria-current','page')
     a.closest('.family')?.classList.add('current')
   }else a.removeAttribute('aria-current')
 })
}
async function route(){
 const id=++revision, [key,query]=location.hash.slice(1).split('?'),p=Object.hasOwn(pages,key)?key:'home'
 document.title=pages[p][0]+' · 洞见'
 closeMenu();clearInterval(bannerTimer)
 const params=new URLSearchParams(query)
 const pickStock=['network','review','recognition'].includes(p)&&!params.get('q')
 
 updateNav(p)
 renderPlot=null
 const study=!pickStock&&['recognition','review'].includes(p)
 window.Studies?.closeLookup()
 if(!study||app.dataset.view!==p)window.Studies?.close()
 if(window.endPricingTask)window.endPricingTask()
 if(app.dataset.view!==p&&app.dataset.view)app.innerHTML='<div class="state">正在打开'+pages[p][0]+'…</div>'
 const y=window.scrollY
 if(y>0&&(app.dataset.view!==p||app.dataset.company!==(params.get('q')||'')))window.scrollTo(0,0)
 if(app.dataset.view!==p) {
   app.getAnimations().forEach(a=>a.cancel())
   if(motion())app.animate([{opacity:.65},{opacity:1}],{duration:135,easing:'ease-out'})
 }
 app.dataset.view=p
 app.dataset.company=new URLSearchParams(query).get('q')||''
 const previous=document.activeElement?.closest('main select,main button[data-base],main .switch button')
 const focusKey=previous?.id||previous?.dataset?.base||previous?.dataset?.code
 app.setAttribute('aria-busy','true')
 const timer=setTimeout(()=>{if(id===revision)document.body.classList.add('pending')},180)
 try{
  const mod=study?'studies':p==='history'?'series':p==='allocation'?'planner':p==='pricing'?'desk-price':null
  await Promise.all([acquire(mod),p==='home'||p==='tour'?null:directory()])

  if(id===revision&&study)rememberStock(p,params.get('q'),params)
  if(id===revision){
    if(pickStock)await universe(params,id,p)
    else await pages[p][1](params,id)
  }
  if(id===revision&&focusKey&&!study&&document.activeElement===document.body){
   const control=previous.id?document.getElementById(focusKey):previous.dataset.code?$('.switch .on'):document.querySelector('[data-base="'+focusKey+'"]')
   control?.focus({preventScroll:true})
  }
 }catch(e){if(id===revision){window.Studies?.close();app.innerHTML='<div class="state">本页未能载入。请通过在线地址或本机 HTTP 服务打开。 <button id="retry">重试</button>　<a href="report.html">阅读报告</a></div>';$('#retry').onclick=route}}
 finally{clearTimeout(timer);if(id===revision){app.removeAttribute('aria-busy');document.body.classList.remove('pending')}}
}
const motion=()=>!matchMedia('(prefers-reduced-motion:reduce)').matches
document.addEventListener('keydown',e=>{
 const group=e.target.closest('.tabs,.switch')
 if(!group||!e.target.matches('button')||e.altKey||e.metaKey||e.ctrlKey)return
 const buttons=[...group.querySelectorAll('button:not(:disabled)')]
 const at=buttons.indexOf(e.target)
 const to={ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:buttons.length-1}[e.key]
 if(to==null)return
 e.preventDefault()
 const next=buttons[(to+buttons.length)%buttons.length]
 next.focus({preventScroll:true});next.click()
})
let debounce
window.addEventListener('resize',()=>{clearTimeout(debounce);debounce=setTimeout(()=>renderPlot?.(),90)})
initMenu()
window.addEventListener('hashchange',route)
route()

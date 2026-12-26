# 改一座地标模型：给 AI 的步骤

这份说明写给在用户电脑上干活的 AI。用户是普通玩家，不会敲命令。目标是改好战双帕弥什剧情地图上的一座模型，做出前后对比图，用户点头以后再提交。

- 只在用户给的文件夹里干活，不动别处的文件。
- 每一步都写了“对了会看到什么”。没看到就先看报错，照“出错时”处理。
- 有的命令要跑几分钟。被中断了就再跑一次，都可以重复运行。
- 这里的 `<编号>` 是用户那段话里的模型编号，例如 `hervoya-station`。

**先看用户写没写“想改什么”和“署名”。没写就现在一起问，只问这一次。** 顺便告诉用户：装软件时可能弹出权限窗口，要点“是”；整个过程大约要下载 1 GB。

## 1. 备好软件和仓库

在用户给的文件夹里，用 PowerShell 运行。`<网站>` 换成这份说明的网址去掉 `ai/model.md` 的部分。

```powershell
Invoke-WebRequest '<网站>ai/setup.ps1' -OutFile setup.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File setup.ps1
```

脚本不长，运行前先读一遍。它检查 Git、Node.js 22 和 Blender，缺哪个就用 winget 从官方来源装哪个，再把仓库下载到 `pgr-story-map` 文件夹，装好依赖。用不到 Python，也用不到游戏客户端。

**对了会看到**：最后一行是“都备好了”。

然后进入仓库，后面的命令都在这里运行：

```powershell
cd pgr-story-map
```

提示找不到 `node` 或 `git`，是这个窗口还没认出刚装的软件，新开一个窗口就行。

不是 Windows 的话，自己装好 Git、Node.js 22 以上、Blender 4.2 以上，再运行：
`git clone --depth 1 https://github.com/Gray-Raven-Fan-Club/pgr-story-map`，进去以后 `npm ci`，再 `npm ci --prefix scripts/model`。苹果电脑和 Linux 还没有试过。

## 2. 取出现在的模型

```powershell
node scripts/model/take.mjs <编号>
node scripts/model/compare.mjs <编号>
node scripts/model/compare.mjs <编号> --map
```

**对了会看到**：`work/<编号>/before.glb`（Blender 能打开）和 `work/<编号>/compare.jpg`。打开图片看，这时左右两边一样，用来认清现在的样子。四行依次是从东南偏南、西南偏西、西北偏北看过去，和从上往下看。`work/<编号>/map.jpg` 是从正上方看的图，带坐标格子，用来查东西在哪。

想看清某几处，写上位置，几处用分号隔开。东是 x，北是 y，单位是米，圆盘中心是 0,0，圆盘半径 100 米：

```powershell
node scripts/model/compare.mjs <编号> --near "20,-10,25; -5,30,15,250,20"
```

每处依次写：东、北、看多大一圈、从哪边看（0 北、90 东、180 南、270 西）、仰角。后两个可以不写。图里先是这几处特写，最后一行是全貌。改过以后不写 `--near`，它会自己找出改动的地方放大。每次都会覆盖 `compare.jpg`，要留着就加 `--out 另一个文件`。

## 3. 想好怎么改

- **自己建的**（取出时会写“玩家自己建的”）：照剧情改。卡片上的说明写了哪些有依据、哪些是补的。`public/data/earth.json`、`public/data/other.json` 里这个地点的 `desc`、`why`、`cite` 是正文依据，`public/data/story.json` 的 `events` 里有在这里发生的事。查不到的可以补，但要在交代时写明是补的，不能说成正文写的。
- **切自游戏关卡的**：可以修补破面和缺口、换清楚的贴图、去掉挡视线的碎片、减少面数。不要加游戏里没有的东西。想从关卡里重新切一块，要另外下载 1 GB 多的场景文件，做法在 `docs/做一座地标.md`；需要新场景的，要有游戏客户端。用户要的改动非这样不可时，告诉用户，不要硬做。
- 贴图只用自己画的、程序生成的，或者写明是 CC0 的（例如 Poly Haven）。不用别的游戏的模型和贴图。
- 用户的要求很笼统（例如“更好看一点”）时，挑一两处最明显的毛病改，不要整个重做。

## 4. 改

写一个 Python 脚本，放在 `work/<编号>/edit.py`，然后运行：

```powershell
node scripts/model/edit.mjs <编号> work/<编号>/edit.py
node scripts/model/put.mjs <编号> work/<编号>/after.glb
node scripts/model/compare.mjs <编号>
```

第一条在后台打开 Blender 跑你的脚本，第二条把结果变成地图用的文件，第三条出对比图。脚本每次都从原来的模型重新开始，所以要写全，改了再跑就行。

脚本里能用 Blender 的全部功能（`bpy`、`bmesh`），还有几个现成的：

| 写法 | 做什么 |
| --- | --- |
| `say('文字', 数字)` | 打印给自己看。不要用 `print` |
| `parts(x0, x1, y0, y1, z0, z1)` | 找出整件都在这个范围里的零件，返回 `[(物体, 面, 最小角, 最大角), …]` |
| `remove(找到的)` | 删掉这些零件 |
| `ground(x, y, 从多高往下)` | 这个位置的表面有多高，摆东西前先问它 |
| `material('名字', (红, 绿, 蓝))` | 新材质。颜色 0 到 1；第三个参数可以写贴图文件的路径 |
| `box(x, y, z, 宽, 深, 高, 材质, 转多少度, tile=4)` | 方块，x、y、z 是底面中心。`tile` 是贴图几米一格，写 0 就是每个面正好铺一整张（木箱、招牌用这个） |
| `tube(x, y, z, 半径, 高, 材质, 顶半径)` | 圆柱、圆台、圆锥 |
| `mesh(点, 面, 材质, (x, y, z), 转多少度)` | 任意形状 |

例子：在空地上立一根带顶的木杆。

```python
wood = material('wood', (.42, .31, .2))
z = ground(10, -5)
say('地面高', z)
tube(10, -5, z - .3, .25, 6, wood)
box(10, -5, z + 5.7, 2, 2, .3, wood, 20)
```

要知道的几件事：

- 模型里每种贴图是一个物体，名字是 `L00`、`L01`……**这些材质不要改名**，放回去时靠名字认。新材质随便起名。连原有的一共最多 64 种，取出时打印的“几种贴图”就是已经用掉的，快满了就几样东西共用一种新材质。已经 64 种的，不能再加，用原有的：`bpy.data.materials['L07']`，可以直接传给 `box`、`tube`、`mesh`。
- 网页只认颜色、贴图和镂空，不认玻璃、发光、金属。亮的东西把颜色画亮，照到的地面也画亮。被遮住的面会自动压暗，所以灯头别放在深灯罩里。
- 三角形最多约 6 万个，超了会自动精简。
- 不要整体移动、缩放。整个重做了一个模型的，放回去时加 `--fit`。
- 从关卡切的模型带着游戏的光影，没动的地方会原样保留，新加的地方取旁边的。

**改完要自己看图。** 每次都用 `--near` 看改动的地方，换两个方向：有没有悬空、陷进地里、穿插，大小对不对（各座的比例不一样，拿旁边的门窗、栏杆量一量，照着定），用户要的东西看不看得出来。不满意就接着改，通常要两三轮。没有看图能力的，用 `parts()` 和 `ground()` 核对位置，并告诉用户自己看不了图。

## 5. 写署名，跑检查

```powershell
node scripts/model/credit.mjs <编号> --name 昵称 --did better --what "改了哪里，一句话"
npm run check
```

- 昵称最多 20 个字。有 GitHub 用户名的再加 `--github 用户名`。不想署名就把 `--name 昵称` 换成 `--none`。
- `--did`：优化写 `better`，修补写 `fix`，整个重做写 `make`（只限自己建的）。
- 自己建的模型，改了以后卡片上的说明不对了，用下面这条加一句，不要自己去改 `earth.json` 和 `boards.json`，很容易连别的地点一起改掉。它在 `docs/地标来源.md` 里也有一行的话，“补上的”那一格也添一句。

```powershell
node scripts/model/note.mjs <编号> --add "仓库门口的路灯是补上的，正文没有写。"
```

最后核对有没有动到别处：

```powershell
node scripts/model/ready.mjs <编号>
```

**对了会看到**：“检查通过”和“核对过了”。打印的每一条 ✗ 都写了要改什么。`npm` 说有安装脚本没有运行，不用管。

想在真的地图上看：运行 `npm run dev -- --port=4180`，等它打印出网址再用浏览器打开，找到这个地点，关掉卡片，放大看。看完把它关掉。

## 6. 给用户看，停下来等

用 `--near` 把每处改动都拍进去，再把 `work/<编号>/compare.jpg` 给用户看。用几句话说清：改了什么；哪些有剧情依据，哪些是补的；有没有没做到的。然后问一句：**“这样可以提交吗？”**

用户没说可以之前，不要往下做。

## 7. 提交

先问用户有没有 GitHub 账号。

**有**：查一下有没有 `gh`（没有就 `winget install --id GitHub.cli -e --source winget`），`gh auth status` 没登录就运行 `gh auth login --web`，让用户自己在浏览器里登录，不要替用户输密码。然后：

```powershell
$me = gh api user --jq .login
$no = gh api user --jq .id
gh repo fork --remote --remote-name mine
git checkout -b model-<编号>
git add public/lm public/data docs
git -c user.name="$me" -c user.email="$no+$me@users.noreply.github.com" commit -F work/<编号>/说明.txt
git push -u mine model-<编号>
gh pr create --repo Gray-Raven-Fan-Club/pgr-story-map --head "${me}:model-<编号>" --title "标题" --body-file work/<编号>/正文.md
```

提交前先写好两个文件（UTF-8）：

- `说明.txt`：第一行是标题，用中文写打开地图会看到什么变化，最多 60 个字，末尾不用句号，例如“赫尔沃耶观测站的仓库亮起了灯”。空一行，写原因，再写一行“验证：npm run check 通过，看过前后对比”。
- `正文.md`：照 `.github/pull_request_template.md` 填，写明剧情依据、哪些是补的、署谁的名。

提完把网址给用户，请用户把 `compare.jpg` 拖进那个网页的评论框。合不合进去由维护的人决定。

**没有**：在网页上交，不用账号。请用户打开 `<网站>swap/?lm=<编号>`，照下面做：

1. 选文件：`work/<编号>/after.glb`，把完整路径告诉用户。
2. “改了哪里”和“署名”写什么，替用户想好，让他复制。
3. 点提交，等一两分钟，看到“交上去了”才算完。

编号里带下划线的暂时不能在网页上交，网页打不开、文件超过 25 MB 也交不了。这时把 `after.glb`、`compare.jpg` 和写着编号、改了哪里、署名的 `说明.txt` 打成一个压缩包，告诉用户放在哪，请用户发到 QQ 群 1141312257。用 `note.mjs` 改过卡片说明的，网页带不过去，把那句话也发到群里。

不管走哪条路，告诉用户：维护的人收下以后，他的名字会写在这座的地图卡片上，没收下不会另外通知。

## 出错时

| 看到 | 怎么办 |
| --- | --- |
| 没有 winget | 照提示的官方网址请用户下载安装，装完再运行 `setup.ps1` |
| 连不上 GitHub、`npm ci` 失败 | 多半是网络。隔一会儿再试两次，还不行就告诉用户 |
| 没找到 Blender | 装在别处的，先运行 `$env:BLENDER = 'blender.exe 的完整路径'` |
| Blender 没跑成 | 看打印出来的报错改脚本，全部输出在 `work/<编号>/blender.log` |
| 大小和原来差太多 | 脚本里整体缩放或移动过，去掉。确实整个重做的加 `--fit` |
| 用了超过 64 种材质 | 合并几种新材质，用同一个 `material()`。原来就有 64 种的，改用原有的材质，写法见第 4 步 |
| 已经取过了 | 不用再取，接着第 4 步 |
| 想从头来 | `git checkout -- public/lm public/data`，再从第 4 步开始 |

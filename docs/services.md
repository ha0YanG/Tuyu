# 图屿｜地图服务接入说明

图屿在浏览器中把道路、水系、地形和影像绘制为壁纸。首次打开使用程序生成的虚构城市「云津」，可离线拖动、缩放、换色、调整文字、分享设置和导出 PNG。HTML 和源码包含服务地址示例及 8 个常用城市的定位点，不附带真实地图瓦片、卫星照片、高程文件或 GeoNames 城市库。

## 先用现有预设

1. 用新版 Chrome 或 Edge 打开 `图屿.html`。使用源码时请先按文末步骤构建。
2. 点击顶部「地图服务」→「在线地图」。首次使用时已填好路网和地形两个预设，均无需在图屿中填写 API Key。若之前改过地址，点「恢复预设」可重新填入整套示例。
3. 按需展开各图层并点「测试连接」。这一步会联网。只需路网时，取消勾选「地形高程」和「卫星纹理」中的「启用此图层」。
4. 点「保存并应用」。从演示切到在线时会加载绍兴。可搜索「上海」，或输入 WGS84 十进制度经纬度，例如 `120.5827, 30.079`，经度在前。选中结果后拖动取景，选择比例和导出分辨率。
5. 要停止在线取图，点「地图服务」→「虚构演示」→「保存并应用」。主页「重置」只重置作品，保留服务设置。

浏览器允许本地存储时会记住模式和服务配置。已保存无密钥的在线模式后，再次打开会直接联网。若启用的服务需要密钥，刷新后会先显示演示，请回到「地图服务」补填密钥并应用。

## 接入范围

| 用途 | 当前预设 | 接口要求 |
| --- | --- | --- |
| 矢量路网，在线必需 | [OpenFreeMap](https://openfreemap.org/) | TileJSON 索引或直连 MVT，采用 [OpenMapTiles 图层结构](https://openmaptiles.org/schema/)，道路图层名为 `transportation` |
| 地形高程，可关闭 | [Mapzen Terrain Tiles / AWS](https://registry.opendata.aws/terrain-tiles/) | Terrarium 编码，256 × 256 PNG，用来计算地形阴影 |
| 卫星纹理，默认关闭 | 可选 EOxCloudless 2016 或自行配置 | XYZ JPEG 或 PNG，需允许重着色和导出 |
| 城市搜索，可选 | [GeoNames](https://www.geonames.org/) | 本机导入 `cities15000.zip` 或 `cities15000.txt`，无在线地名查询接口 |

当前预设地址与源码中的 `providers.example.json` 一致。可直接复制到对应的「地址」字段。

| 格式 | 预设地址 |
| --- | --- |
| TileJSON | `https://tiles.openfreemap.org/planet` |
| Terrarium | `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` |

未配置卫星纹理时，城市纹理滑块仍能调节路网中的建筑与用地。图屿支持可直接拼接的瓦片地址，未实现通用 WMTS 服务发现、TMS 翻转、坐标纠偏或 Terrain-RGB 解码。高德、腾讯、百度、天地图等平台的 SDK 和专有 API 均未集成。普通底图图片无法提供分级道路和水系数据。

## 换成自有或获授权的服务

在「在线地图」展开对应图层，选择格式，填写地址、署名和必要的 API Key。切换地址会清空密钥。下列 `example.com` 仅示意路径结构，需替换为真实服务。

| 格式 | 地址示例 |
| --- | --- |
| MVT · OpenMapTiles | `https://example.com/tiles/{z}/{x}/{y}.pbf?token={key}` |
| TileJSON → OpenMapTiles | `https://example.com/tiles/index.json` |
| Terrarium | `https://example.com/elevation/{z}/{x}/{y}.png` |
| XYZ | `https://example.com/imagery/{z}/{x}/{y}.jpg` |

- **坐标和层级**　服务使用 Web Mercator（EPSG:3857）及 XYZ 编号，原点在左上。程序按缩放请求矢量层级 3–14，栅格最高 12。可选矢量图层包括 `water`、`waterway`、`landcover`、`landuse`、`building`。道路分级使用 `class` 属性。
- **TileJSON**　读取 `tiles[0]`，要求为包含三个占位符的绝对地址，与索引的协议、主机、端口相同。若索引指向独立 CDN，可在确认授权后改用 MVT 直连模板。索引中的查询参数不会自动转发到瓦片地址。
- **网络**　仅支持可直接读取的 HTTPS 地址，不跟随重定向，不携带 Cookie。浏览器需能通过 CORS 读取索引和瓦片。服务端应按实际部署来源设置跨域策略。直接双击 HTML 时来源可能是 `null`，受限服务可将构建产物放到已获允许的 HTTPS 站点使用。
- **鉴权**　查询参数值只接受 `{key}`、`{z}`、`{x}`、`{y}` 占位符。无密钥时去掉示例中的 `?token={key}`。需要密钥时保留占位符，真实值只填「API Key」。需要固定查询参数、请求头签名或私有凭据的服务需另行适配。浏览器端仅适合受限的客户端密钥，服务端密钥应由自己的后端保管。
- **署名**　按服务条款填写数据提供方、许可链接及改动说明。替换地址后核对署名，避免沿用旧来源。点单个图层的「还原预设」可恢复该层的地址、格式和署名。

### 如何判断接入成功

「测试连接」固定请求上海附近 `z=12, x=3430, y=1673` 的一个样点。矢量服务检查能否解码并找到非空道路图层，地形检查 256 × 256 PNG，影像检查 JPEG 或 PNG 能否读取。测试无法确认坐标系、Terrarium 编码、其他区域覆盖或使用授权。区域服务不覆盖上海时，可跳过测试，在应用后搜索覆盖区内的坐标验证。

| 现象 | 排查方法 |
| --- | --- |
| 请求超时、跨域或证书报错 | 在目标网络检查 HTTPS 证书、CORS 和最终地址。每次请求限时 14 秒。海外预设在中国大陆不同网络下的可用性可能不同。 |
| 返回 401、403 或 429 | 检查密钥、来源限制、调用权限和配额。一次完整取景会请求多张瓦片。 |
| 路网加载失败 | 核对图层结构、瓦片编号、覆盖范围和层级。路网缺失时暂停导出，修复后点「重试」。 |
| 地形或纹理未加载 | 可重试或关闭该图层，导出时会省略缺失图层。地形异常时核对高程编码，Terrarium 高程为 `R × 256 + G + B / 256 − 32768` 米。 |

## 扩充城市搜索

1. 下载 GeoNames 的 [cities15000.zip](https://download.geonames.org/export/dump/cities15000.zip)。
2. 进入「地图服务」→「在线地图」→「城市搜索」→「选择文件」。可直接选原始 ZIP，若浏览器不支持解压，请选解压后的 TXT。文件和解压后数据均需在 24 MB 以内。
3. 检查显示的城市数量，勾选「启用已导入的城市库」，点「保存并应用」。可尝试搜索 `Lisbon`。中文搜索取决于数据中的别名。

城市库在本机解析，保存在浏览器 IndexedDB。取消勾选可停用，点击「清除城市库」并保存可删除。未导入时仍可检索常用城市和输入经纬度。

## 配置备份和作品分享

- **备份服务**　「导出配置」保存当前表单为 JSON。导入时选择[本仓库的示例配置](../providers.example.json)或自己的配置文件（版本 1，最大 32 KB）。导入只填表，先核对地址、署名和启用项，再点「保存并应用」。配置包含各图层的 `visible` 开关，不含城市库、取景参数或专用 API Key 输入框的内容。
- **分享作品**　「快速分享」生成的真实地图码以 `TY1-` 开头，含精确中心位置、缩放、比例、配色和文字设置。演示码以 `TYD1-` 开头。请在对应模式使用。特征码不含服务配置、密钥、真实瓦片或字体文件。不同数据源和本机字体可能使画面有差异。
- **隐私**　只导入可信配置。地址和署名会被保存及导出，请勿将密钥直接写入这些字段。测试和取图时，所选服务可看到请求 IP、瓦片编号和发送给它的密钥，服务日志也可能记录查询参数。实际取景范围可由瓦片编号推断。

## 在画面上显示图源署名

1. 在「地图服务」→「在线地图」展开需要署名的图层，填写署名并勾选「在壁纸上显示署名」。第三方服务条款需要自行核对。仅凭 URL 无法判断所有服务的授权要求。
2. 如需使用 EOxCloudless 2016，在「卫星纹理」勾选「启用此图层」，点「填入 EOxCloudless 2016」并保存。该预设自动填写署名。对 `eox.at` 及其子域名强制开启画面署名，包括导入的旧配置。其他年份或代理域名请另外核对授权及署名。
3. 画面加载后，直接拖动署名，或在「图源署名」面板调节水平位置、垂直位置和字号。位置百分比相对于可移动范围，字号以输出短边为基准，最小 11 像素。多个来源合并成一组，独立于城市标题。「恢复默认」回到底部居中和 100% 字号。已有布局沿用浏览器中保存的位置。多行文字共用中心线，以细描边保持对比度，文字后方不绘制底框。
4. 实际使用的图层参与署名。关闭图层、把地形或影像强度设为零、图层未加载时，相应署名会移除。多行署名放不下时需调整字号或输出尺寸后再导出。请按最终展示尺寸检查可读性。

### 画面上保留哪些文字

预设图源使用简短署名。以下规则只影响壁纸画面。「地图数据」、复制的署名和 PNG 元数据仍保留完整来源。自行配置的其他服务和用户补充的地区声明按原文排版。

- **EOxCloudless 2016**　按 [EOX 官方 FAQ](https://cloudless.eox.at/documentation/faq) 保留指定的影像名称、网址、公司和数据年份。图片上显示 `EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)`。分享时请随图提供改色说明和 [CC BY 4.0 许可链接](https://creativecommons.org/licenses/by/4.0/legalcode.en#s3a)。
- **路网**　[OpenFreeMap](https://openfreemap.org/) 允许略去自身名称。静态图保留 [OpenMapTiles.org](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md)、© OpenStreetMap 和 [OSMF 要求的版权网址](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)。
- **地形**　预设简写为 `Mapzen · USGS / NOAA`，只标记通用来源。各地区的高程提供方不同，使用前请核对下方的地区清单，在「地图服务」的地形署名中补充当地要求的内容。

## 数据来源与公开使用

在线界面的「地图数据」显示来源。无论是否在画面内展示，导出时均将当前使用的数据署名写入 PNG 的 Copyright 和 XMP 版权字段。平台可能删除元数据。若许可要求可见署名，单靠元数据无法满足要求。

- 路网涉及 [OpenFreeMap](https://openfreemap.org/)、[OpenMapTiles](https://openmaptiles.org/) 和 [© OpenStreetMap contributors，ODbL](https://www.openstreetmap.org/copyright)。
- Mapzen 高程数据的来源随地区而异，参阅 [各地区高程署名要求](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。
- 在线地图可点「地图数据」→「复制当前署名」。按来源要求在画面内或图片附近保留署名、许可链接，并按地区补全高程来源。详见[第三方说明](../THIRD_PARTY_NOTICES.md)。
- [GeoNames](https://www.geonames.org/) 城市索引经筛选转换，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

代码许可、数据许可、服务使用条款和地图公开展示要求应分别核对。公开源码、部署在线服务、分享真实地图截图或宣传壁纸前，请按使用地区和场景确认许可、署名、地图审核及审图号等适用要求。默认演示和用户自行配置服务不构成合规保证。仅演示工具功能时可使用虚构城市截图。

## 从源码构建

建议使用 Node.js 22 或更高版本和 npm。在解压后的 `package.json` 所在目录运行以下命令。首次安装依赖通常需要联网。

```sh
npm ci
npm run build
```

打开生成的 `dist/图屿.html` 即可使用。源码中的 `index.html` 是构建模板。修改 `providers.example.json` 后需重新构建，浏览器中已有的配置可在「地图服务」中点「恢复预设」后应用。

构建工具为 esbuild。导出的 HTML 内含图屿及 @mapbox/vector-tile、@mapbox/point-geometry 和 pbf 的许可文本，可在「地图数据」→「项目、其他数据与开源组件许可」查看。

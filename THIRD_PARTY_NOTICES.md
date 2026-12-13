# 第三方组件与数据

## 软件组件

下表列出锁文件中使用的组件。执行 `npm run build` 时，构建脚本会读取随包安装的许可文件，将图屿及前三项浏览器运行时组件的完整许可文本写入 HTML。可在「地图数据」→「项目、其他数据与开源组件许可」查看。分发构建产物时请保留这些文本。

| 组件 | 版本 | 许可 | 用途 |
| --- | --- | --- | --- |
| [@mapbox/vector-tile](https://github.com/mapbox/vector-tile-js) | 3.0.0 | BSD-3-Clause | 解码矢量瓦片 |
| [@mapbox/point-geometry](https://github.com/mapbox/point-geometry) | 1.1.0 | ISC | 几何运算 |
| [pbf](https://github.com/mapbox/pbf) | 5.2.1 | BSD-3-Clause | 解析二进制数据 |
| [esbuild](https://github.com/evanw/esbuild) 及其平台二进制包 | 0.28.2 | MIT | 本地构建 |
| [@types/geojson](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/geojson) | 7946.0.16 | MIT | 间接类型依赖 |
| [protocol-buffers-schema](https://github.com/mafintosh/protocol-buffers-schema) | 3.6.1 | MIT | pbf 的间接依赖 |

## 可选数据和服务

仓库中的预览图来自图屿自己的虚构演示。下列外部数据不随源码或构建产物分发。软件使用 MIT 许可，不改变外部数据、服务或用户导入字体的使用条件。

- **矢量路网**　[OpenFreeMap](https://openfreemap.org/) · [© OpenMapTiles](https://openmaptiles.org/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。OSM 数据采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。图屿使用 OpenMapTiles 图层结构，自行绘制和配色。参见 [OpenMapTiles 设计许可与署名要求](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md)及 [OSMF 署名指南](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)。
- **高程**　[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)。图屿根据高程计算阴影。原始数据提供方包括 USGS、NOAA 及各地区机构。请按实际覆盖区域查阅[高程来源与署名清单](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)，补齐相应声明。
- **城市搜索**　选用 [GeoNames](https://www.geonames.org/) 的 [cities15000](https://download.geonames.org/export/dump/readme.txt) 时，浏览器会在本地筛选和转换地名、别名与坐标，原始数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- **卫星纹理**　可选 EOxCloudless 2016，默认关闭。EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)。图屿对影像进行重着色。该版本数据使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，公开端点适用公平使用要求，其他年份的许可可能不同。根据 [EOX 官方 FAQ](https://cloudless.eox.at/documentation/faq)，含该影像的导出物要求画面内可见署名。程序在使用该来源时自动绘制署名。裁切、转发或制作视频时请保持署名可读。
- **自定义影像与字体**　仅导入自己有权使用的内容，核对改色、导出和公开用途。其他图源请自行核实署名文字、位置、大小和其他授权要求。

公开发布真实地图图片时，PNG 元数据可能被清除。请按适用条款在图片附近提供清晰署名及许可链接。若授权要求与输出方式不兼容，请更换服务或另获授权。

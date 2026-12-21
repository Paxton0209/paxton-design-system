# 设计基础（Foundations）

跨项目检查见 [SPEC 第 1 节](../SPEC.md)。[网页](../web/README.md)和[车机](../hmi/README.md)分别使用各自的变量和组件。文章插图从[配图参考](../illustrations/README.md)进入。

## 场景叠层与色带验收

1. 在最终成图上选取文字和图标实际经过的最亮、最暗背景，分别核对浅色与深色。保留背景图、半透明面板与遮罩，按叠加后的前景色和它下方的实际背景比较。按目标产品对文字或图标的要求判定，记录不通过的位置、主题和状态。
2. 同一段白字经过深色路面和浅色地平线时，要分别取样。若只有部分位置不清楚，优先调整信息位置，或使用已有局部遮罩再测。地图移动、场景切换和图像加载完成后都要复核。
3. 色彩规范页按用途展示样本。场景材质和语音光效分开展示，透明端露出实际底图。连续色带由同一外框裁切。需要描边时使用不参与布局的内描边，放大查看两端、接缝与透明端。

## English

Check actual composited text and icons over the brightest and darkest areas they can cross in both themes. Recheck after motion or loading. Use a shared clip for continuous swatches and inspect transparent stops over the intended background. See the [web](../web/README.md) and [cockpit](../hmi/README.md) guides for the applicable components and variables.

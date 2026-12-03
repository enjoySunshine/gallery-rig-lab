/**
 * gallery-rig.js
 *
 * 追光楼座侧廊打到台心的一整套机位、投影与灯杆转动数据。
 * 全部矩阵与四元数运算都走仓库里的 gl-matrix（JS Number 双精度，
 * 与参考实现逐位一致）。台心投进画面后那一格极小但非零的竖向值，
 * 整条管线不做任何收零处理。
 */
import * as mat4 from "./mat4.js";
import * as vec3 from "./vec3.js";
import * as vec4 from "./vec4.js";
import * as quat from "./quat.js";

/** 画面宽 16、高 9 */
export const SCREEN = Object.freeze({ width: 16, height: 9 });

/** 竖向张开 50 度；近处 0.8，远处 24 */
export const FOVY_DEGREES = 50;
export const NEAR = 0.8;
export const FAR = 24;

/** 机位：横 6、高 11、深 4 */
export const EYE = Object.freeze([6, 11, 4]);
/** 台心：横 1、高 2、深 0 */
export const STAGE_CENTER = Object.freeze([1, 2, 0]);
/** 上方是高 1 */
export const UP = Object.freeze([0, 1, 0]);

/** 台心旁边的道具：横 2、高 3、深 1 */
export const PROP = Object.freeze([2, 3, 1]);
/** 画出上沿的吊杆：横 0、高 8、深 2 */
export const BOOM = Object.freeze([0, 8, 2]);
/** 画出下沿的侧幕：横 9、高 1、深 3 */
export const WING = Object.freeze([9, 1, 3]);

/** 灯杆依次转 30 度、40 度、50 度 */
export const LIGHT_ANGLES_DEGREES = Object.freeze([30, 40, 50]);

function toVec3(v) {
  return vec3.fromValues(v[0], v[1], v[2]);
}

/**
 * 机位到台心的直线距离（sqrt(122) = 11.045361017187261）。
 */
export function eyeDistance() {
  return vec3.distance(toVec3(EYE), toVec3(STAGE_CENTER));
}

/**
 * 用整数差分项核对距离平方：5^2 + 9^2 + 4^2 = 122。
 */
export function eyeDistanceSquaredByComponents() {
  const dx = EYE[0] - STAGE_CENTER[0];
  const dy = EYE[1] - STAGE_CENTER[1];
  const dz = EYE[2] - STAGE_CENTER[2];
  return dx * dx + dy * dy + dz * dz;
}

/**
 * 视图矩阵（列主序）。
 *  - [2]  朝前那一格
 *  - [0]  左向第一格
 *  - [12..14] 平移三项
 */
export function buildViewMatrix() {
  return mat4.lookAt(mat4.create(), toVec3(EYE), toVec3(STAGE_CENTER), toVec3(UP));
}

/**
 * 透视投影矩阵。
 * @param {boolean} depthZeroToOne false => OpenGL [-1,1]（默认 perspectiveNO），
 *                                 true  => WebGPU/Vulkan [0,1]（perspectiveZO）
 */
export function buildProjectionMatrix(depthZeroToOne = false) {
  const fovy = (FOVY_DEGREES * Math.PI) / 180;
  const aspect = SCREEN.width / SCREEN.height;
  return depthZeroToOne
    ? mat4.perspectiveZO(mat4.create(), fovy, aspect, NEAR, FAR)
    : mat4.perspective(mat4.create(), fovy, aspect, NEAR, FAR);
}

/** 投影 × 视图 的合成矩阵。 */
export function buildViewProjection(depthZeroToOne = false) {
  return mat4.multiply(
    mat4.create(),
    buildProjectionMatrix(depthZeroToOne),
    buildViewMatrix(),
  );
}

/**
 * 把一个世界坐标点投进画面，返回 NDC 与齐次分母：
 * { x, y, z, w }。除法顺序与 gl-matrix 的 vec4.transformMat4 完全一致，
 * 因此台心的 y 会保留为 -1.0792701474481607e-8，绝不在这里收成 0。
 */
export function projectPoint(point, { depthZeroToOne = false } = {}) {
  const clip = vec4.transformMat4(
    vec4.create(),
    vec4.fromValues(point[0], point[1], point[2], 1),
    buildViewProjection(depthZeroToOne),
  );
  const w = clip[3];
  return { x: clip[0] / w, y: clip[1] / w, z: clip[2] / w, w };
}

/**
 * 台心投影。题意：竖向停在 -1.0792701474481607e-8，
 * 这一格不收成 0 就停——本函数原样返回管线算出的浮点数。
 */
export function projectStageCenter(options) {
  return projectPoint(STAGE_CENTER, options);
}

/** 横竖两项都严格落在画面内（|x| < 1 且 |y| < 1）。 */
export function insideFrame(ndc) {
  return Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1;
}

/** 竖向越过 +1，画出上沿。 */
export function crossesTopEdge(ndc) {
  return ndc.y > 1;
}

/** 竖向越过 -1，画出下沿。 */
export function crossesBottomEdge(ndc) {
  return ndc.y < -1;
}

/** 深度仍落在近处与远处之间（NO 投影下 NDC z 在 [0,1]）。 */
export function withinDepthRange(ndc) {
  return ndc.z >= 0 && ndc.z <= 1;
}

/** 把台心、道具、吊杆、侧幕一次全部投进画面。 */
export function surveyStage() {
  return {
    center: projectPoint(STAGE_CENTER),
    prop: projectPoint(PROP),
    boom: projectPoint(BOOM),
    wing: projectPoint(WING),
  };
}

/**
 * 这一帧是否同时容纳四个标记：
 * 台心与道具在画面里，吊杆画出上沿、侧幕画出下沿，
 * 且四个点的深度都在近远之间。
 */
export function frameContainsAllMarks(survey = surveyStage()) {
  return (
    insideFrame(survey.center) &&
    insideFrame(survey.prop) &&
    crossesTopEdge(survey.boom) &&
    crossesBottomEdge(survey.wing) &&
    [survey.center, survey.prop, survey.boom, survey.wing].every(withinDepthRange)
  );
}

/**
 * 灯杆四元数。
 * @param {string} [order] gl-matrix 欧拉转序，默认 "zyx"
 */
export function lightBarQuaternion(order) {
  const [x, y, z] = LIGHT_ANGLES_DEGREES;
  return order === undefined
    ? quat.fromEuler(quat.create(), x, y, z)
    : quat.fromEuler(quat.create(), x, y, z, order);
}

/** 默认转序（zyx）下的灯杆四元数。 */
export function defaultRigQuaternion() {
  return lightBarQuaternion();
}

/** xyz 转序下的灯杆四元数。 */
export function xyzRigQuaternion() {
  return lightBarQuaternion("xyz");
}

/**
 * 从默认转序四元数球面插值到 xyz 转序四元数。
 * t = 0.25 即“走到四分之一处”。
 */
export function rigQuaternionAt(t) {
  return quat.slerp(quat.create(), defaultRigQuaternion(), xyzRigQuaternion(), t);
}

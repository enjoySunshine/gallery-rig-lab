import * as rig from "../../src/gallery-rig.js";

// 投影格是 float 存储、参考公式走 double，题面给出的残差在 1e-8 量级
const EPS = 1e-7;

// 题面逐位给出的参考值
const REF = {
  distance: 11.045361017187261,
  view: {
    forward: 0.45267874002456665,   // view[2]，朝前那一格
    left: 0.6246950626373291,      // view[0]，左向第一格
    tx: -0.6246950626373291,
    ty: -0.5231543779373169,
    tz: -13.127683639526367,
  },
  projectionNO: {
    xScale: 1.2062851190567017,
    yScale: 2.1445069313049316,
    depth: -1.0689655542373657,
    nearFar: -1.6551724672317505,
  },
  projectionZO: {
    depth: -1.034482717514038,
    nearFar: -0.8275862336158752,
  },
  center: { x: 0, y: -1.0792701474481607e-8, z: 0.9191133648957973, w: 11.045361518859863 },
  prop:   { x: -0.02000804129727899, y: -0.12881374798746006, z: 0.8931773782003133, w: 9.415718078613281 },
  boom:   { x: -0.44818014531611966, y: 1.1284081913110133, z: 0.7877045255105389, w: 5.884823799133301 },
  wing:   { x: 0.4477749307960773, y: -2.1578746133790627, z: 0.8375482374058728, w: 7.152324199676514 },
  wMinusDistance: 5.016726021267459e-7,
  quatDefault: [0.08080469071865082, 0.4021984934806824, 0.303371787071228, 0.860042154788971],
  quatXYZ:     [0.36004218459129333, 0.19662822782993317, 0.4638269245624542, 0.785220742225647],
  quatQuarter: [0.15349942445755005, 0.35542961955070496, 0.34889888763427734, 0.8534502387046814],
};

function expectNdc(actual, expected) {
  expect(actual.x).toBe(expected.x);
  expect(actual.y).toBe(expected.y);
  expect(actual.z).toBe(expected.z);
  expect(actual.w).toBe(expected.w);
}

describe("gallery-rig: 追光、台心与十六比九的画面", function () {
  describe("机位与台心的几何", function () {
    it("横向差 5、高度差 9、深度差 4，距离平方是 122", function () {
      expect(rig.EYE[0] - rig.STAGE_CENTER[0]).toBe(5);
      expect(rig.EYE[1] - rig.STAGE_CENTER[1]).toBe(9);
      expect(rig.EYE[2] - rig.STAGE_CENTER[2]).toBe(4);
      expect(5 * 5 + 9 * 9 + 4 * 4).toBe(122);
      expect(rig.eyeDistanceSquaredByComponents()).toBe(122);
    });

    it("直线距离是 sqrt(122)，逐位等于题面值", function () {
      expect(rig.eyeDistance()).toBe(REF.distance);
    });

    it("近远之和 24.8、之差 23.2", function () {
      expect(rig.NEAR + rig.FAR).toBe(24.8);
      expect(rig.FAR - rig.NEAR).toBe(23.2);
    });
  });

  describe("视图矩阵", function () {
    const view = rig.buildViewMatrix();

    it("朝前那一格 view[2] 与左向第一格 view[0] 逐位一致", function () {
      expect(view[2]).toBe(REF.view.forward);
      expect(view[0]).toBe(REF.view.left);
    });

    it("平移三项逐位一致", function () {
      expect(view[12]).toBe(REF.view.tx);
      expect(view[13]).toBe(REF.view.ty);
      expect(view[14]).toBe(REF.view.tz);
    });

    it("左向第一格和平移第一项相加正好是 0", function () {
      expect(view[0] + view[12]).toBe(0);
    });
  });

  describe("投影矩阵（[-1,1] 深度）", function () {
    const p = rig.buildProjectionMatrix(false);

    it("横向缩放与竖向缩放逐位一致", function () {
      expect(p[0]).toBe(REF.projectionNO.xScale);
      expect(p[5]).toBe(REF.projectionNO.yScale);
    });

    it("深度格与近远平移格逐位一致", function () {
      expect(p[10]).toBe(REF.projectionNO.depth);
      expect(p[14]).toBe(REF.projectionNO.nearFar);
    });

    it("24.8 / 23.2 与深度格相加在浮点误差内为 0", function () {
      const quotient = (rig.NEAR + rig.FAR) / (rig.FAR - rig.NEAR);
      expect(quotient).toBe(1.0689655172413794);
      const residual = p[10] + quotient;
      expect(residual).toBe(-3.699598627449063e-8);
      expect(Math.abs(residual)).toBeLessThan(EPS);
    });

    it("|2·far·near/(near-far)| 与近远平移格相加在浮点误差内为 0", function () {
      const nf = Math.abs((2 * rig.FAR * rig.NEAR) / (rig.NEAR - rig.FAR));
      expect(nf).toBe(1.6551724137931036);
      const residual = p[14] + nf;
      expect(residual).toBe(-5.3438646840930915e-8);
      expect(Math.abs(residual)).toBeLessThan(EPS);
    });
  });

  describe("投影矩阵（[0,1] 深度）", function () {
    const zo = rig.buildProjectionMatrix(true);
    const no = rig.buildProjectionMatrix(false);

    it("深度格与近远平移格逐位一致", function () {
      expect(zo[10]).toBe(REF.projectionZO.depth);
      expect(zo[14]).toBe(REF.projectionZO.nearFar);
    });

    it("24 / 23.2 与深度格相加在浮点误差内为 0", function () {
      const quotient = rig.FAR / (rig.FAR - rig.NEAR);
      expect(quotient).toBe(1.0344827586206897);
      const residual = zo[10] + quotient;
      expect(residual).toBe(4.110665163814531e-8);
      expect(Math.abs(residual)).toBeLessThan(EPS);
    });

    it("两套近远平移格相除正好是 2", function () {
      expect(no[14] / zo[14]).toBe(2);
    });
  });

  describe("四个标记点投进画面", function () {
    const survey = rig.surveyStage();

    it("台心 NDC 与齐次分母逐位一致", function () {
      expectNdc(survey.center, REF.center);
    });

    it("道具 NDC 与齐次分母逐位一致", function () {
      expectNdc(survey.prop, REF.prop);
    });

    it("吊杆 NDC 与齐次分母逐位一致", function () {
      expectNdc(survey.boom, REF.boom);
    });

    it("侧幕 NDC 与齐次分母逐位一致", function () {
      expectNdc(survey.wing, REF.wing);
    });

    it("台心齐次分母比直线距离多 5.016726021267459e-7", function () {
      expect(survey.center.w - rig.eyeDistance()).toBe(REF.wMinusDistance);
    });

    it("台心横向正好是 0", function () {
      expect(survey.center.x).toBe(0);
    });

    // 题意：竖向停在 -1.0792701474481607e-8，这一格不收成 0 就停。
    it("台心竖向保留非零浮点，绝不收成 0", function () {
      expect(survey.center.y).toBe(REF.center.y);
      expect(survey.center.y).not.toBe(0);
      expect(Object.is(survey.center.y, -0)).toBe(false);
      expect(Number.isFinite(survey.center.y)).toBe(true);
    });

    it("台心深度仍在 0 和 1 之间", function () {
      expect(rig.withinDepthRange(survey.center)).toBe(true);
      expect(survey.center.z > 0 && survey.center.z < 1).toBe(true);
    });

    it("道具三项绝对值都小于 1，还在画面里面", function () {
      expect(Math.abs(survey.prop.x) < 1).toBe(true);
      expect(Math.abs(survey.prop.y) < 1).toBe(true);
      expect(rig.insideFrame(survey.prop)).toBe(true);
    });

    it("吊杆竖向大于 1，画出上沿", function () {
      expect(survey.boom.y > 1).toBe(true);
      expect(rig.crossesTopEdge(survey.boom)).toBe(true);
      expect(rig.insideFrame(survey.boom)).toBe(false);
    });

    it("侧幕竖向小于 -1，画出下沿", function () {
      expect(survey.wing.y < -1).toBe(true);
      expect(rig.crossesBottomEdge(survey.wing)).toBe(true);
      expect(rig.insideFrame(survey.wing)).toBe(false);
    });

    it("四个点的深度都在近远之间", function () {
      for (const key of ["center", "prop", "boom", "wing"]) {
        expect(rig.withinDepthRange(survey[key])).toBe(true);
      }
    });

    it("这一帧同时看见台心、道具、上沿吊杆与下沿侧幕", function () {
      expect(rig.frameContainsAllMarks(survey)).toBe(true);
    });
  });

  describe("灯杆四元数（30、40、50 度）", function () {
    it("默认 zyx 转序的四个数逐位一致", function () {
      expect(Array.from(rig.defaultRigQuaternion())).toBeEqualish(REF.quatDefault);
      expect(rig.defaultRigQuaternion()[0]).toBe(REF.quatDefault[0]);
      expect(rig.defaultRigQuaternion()[3]).toBe(REF.quatDefault[3]);
    });

    it("xyz 转序的四个数逐位一致", function () {
      expect(Array.from(rig.xyzRigQuaternion())).toBeEqualish(REF.quatXYZ);
      expect(rig.xyzRigQuaternion()[0]).toBe(REF.quatXYZ[0]);
      expect(rig.xyzRigQuaternion()[3]).toBe(REF.quatXYZ[3]);
    });

    it("两套转序的第一个数并不相同", function () {
      expect(rig.defaultRigQuaternion()[0] === rig.xyzRigQuaternion()[0]).toBe(false);
    });

    it("走到四分之一处（slerp t=0.25）的四个数逐位一致", function () {
      const q = rig.rigQuaternionAt(0.25);
      expect(Array.from(q)).toBeEqualish(REF.quatQuarter);
      expect(q[1]).toBe(REF.quatQuarter[1]);
      expect(q[2]).toBe(REF.quatQuarter[2]);
      expect(q[3]).toBe(REF.quatQuarter[3]);
    });
  });
});

/**
 * Chỉnh màu cuối + sương là là mặt đất cho MỌI vật liệu Three.js, bằng cách sửa các đoạn shader dùng chung
 * (`ShaderChunk`). Không thêm lượt render nào (không cần EffectComposer) nên gần như không tốn FPS.
 * Phải chạy TRƯỚC khi vật liệu đầu tiên được dựng shader → được gọi ngay khi nạp `render/stage.ts`.
 * Số chỉnh ở `src/config/look.ts`.
 */
import * as THREE from 'three';
import { COLOR_GRADE, HEIGHT_MIST } from '../config/look';

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export function gradeGlsl(g = COLOR_GRADE): string {
  const [r, gg, b] = g.white_balance;
  return /* glsl */ `
vec3 vkuGrade( vec3 c ) {
	vec3 p = pow( max( c, 0.0 ), vec3( 1.0 / 2.2 ) );
	float mx = max( p.r, max( p.g, p.b ) );
	float d = mx - min( p.r, min( p.g, p.b ) );
	float h = 0.0;
	if ( d > 1e-4 ) {
		if ( mx == p.r ) h = 60.0 * mod( ( p.g - p.b ) / d, 6.0 );
		else if ( mx == p.g ) h = 60.0 * ( ( p.b - p.r ) / d + 2.0 );
		else h = 60.0 * ( ( p.r - p.g ) / d + 4.0 );
	}
	float s = mx > 1e-4 ? d / mx : 0.0;
	float hd = ( h - ${f(g.yellow_hue_deg)} ) / ${f(g.yellow_width_deg)};
	float w = exp( - hd * hd ) * smoothstep( 0.12, 0.5, s );
	float l = dot( p, vec3( 0.2126, 0.7152, 0.0722 ) );
	p = mix( p, vec3( l ), ${f(g.yellow_desaturate)} * w );
	p = mix( vec3( l ), p, ${f(g.saturation)} * mix( ${f(g.shadow_saturation)}, 1.0, smoothstep( 0.08, 0.45, l ) ) );
	c = pow( max( p, 0.0 ), vec3( 2.2 ) ) * vec3( ${f(r)}, ${f(gg)}, ${f(b)} );
	c = 0.18 * pow( max( c, 0.0 ) / 0.18, vec3( ${f(g.contrast)} ) );
	c += ${f(g.shadow_lift)} * ( 1.0 - c );
	return clamp( c, 0.0, 1.0 );
}
`;
}

let installed = false;

/** Sửa ShaderChunk một lần cho cả phiên. Gọi lại không sao. */
export function installColorGrade(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as Record<string, string>;
  const m = HEIGHT_MIST;

  // 1) Chỉnh màu sau tone mapping (chỉ vật liệu có tone mapping — tức mọi vật 3D trong cảnh).
  C.tonemapping_pars_fragment += gradeGlsl();
  C.tonemapping_fragment = /* glsl */ `
#if defined( TONE_MAPPING )
	gl_FragColor.rgb = vkuGrade( toneMapping( gl_FragColor.rgb ) );
#endif
`;

  // 2) Sương: giữ sương xa như cũ, cộng thêm lớp sương thấp theo độ cao (tính từ mvPosition, nên chạy được
  //    cả với instancing, skinning và viền OutlineEffect — mọi shader có fog_vertex đều đã có mvPosition).
  C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying float vFogHeight;
#endif
`;
  C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogHeight = ( transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) ).y;
#endif
`;
  C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying float vFogHeight;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif
`;
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	float vkuMist = ${f(m.strength)}
		* ( 1.0 - smoothstep( ${f(m.base_m)}, ${f(m.base_m + m.height_m)}, vFogHeight ) )
		* smoothstep( ${f(m.near_m)}, ${f(m.far_m)}, vFogDepth );
	fogFactor = clamp( max( fogFactor, vkuMist ), 0.0, 1.0 );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;
}

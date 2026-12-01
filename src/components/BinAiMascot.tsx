import React from 'react';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

type BinAiMascotProps = {
  width?: number;
  height?: number;
};

export default function BinAiMascot({ width = 104, height = 126 }: BinAiMascotProps) {
  return (
    <Svg width={width} height={height} viewBox="0 0 120 146" fill="none" accessibilityLabel="Mascotte AI di BIN">
      <Defs>
        <LinearGradient id="binAiShell" x1="30" y1="22" x2="92" y2="100" gradientUnits="userSpaceOnUse">
          <Stop stopColor="#FFFDF2" />
          <Stop offset="1" stopColor="#E8E6D5" />
        </LinearGradient>
        <LinearGradient id="binAiGreen" x1="22" y1="54" x2="100" y2="132" gradientUnits="userSpaceOnUse">
          <Stop stopColor="#438B52" />
          <Stop offset="1" stopColor="#16442F" />
        </LinearGradient>
        <LinearGradient id="binAiFace" x1="42" y1="38" x2="79" y2="81" gradientUnits="userSpaceOnUse">
          <Stop stopColor="#123B2C" />
          <Stop offset="1" stopColor="#071F19" />
        </LinearGradient>
      </Defs>

      <Ellipse cx="60" cy="139" rx="35" ry="4" fill="#204B3A" opacity="0.13" />

      {/* Germoglio */}
      <Path d="M60 28C59 20 57 15 52 10" stroke="#17462F" strokeWidth="4" strokeLinecap="round" />
      <Path d="M55 15C40 16 32 9 31 2C44 0 54 5 58 13" fill="#3E8D4C" stroke="#17462F" strokeWidth="3" strokeLinejoin="round" />
      <Path d="M61 15C66 4 77 1 88 5C85 17 74 22 62 19" fill="#69A94E" stroke="#17462F" strokeWidth="3" strokeLinejoin="round" />

      {/* Testa e auricolari */}
      <Rect x="24" y="25" width="72" height="67" rx="27" fill="url(#binAiShell)" stroke="#123D2C" strokeWidth="4" />
      <Rect x="17" y="48" width="14" height="25" rx="7" fill="url(#binAiGreen)" stroke="#123D2C" strokeWidth="3" />
      <Rect x="89" y="48" width="14" height="25" rx="7" fill="url(#binAiGreen)" stroke="#123D2C" strokeWidth="3" />
      <Rect x="34" y="37" width="52" height="43" rx="18" fill="url(#binAiFace)" stroke="#0C3023" strokeWidth="2" />
      <Path d="M45 56C48 49 53 49 56 56M65 56C68 49 73 49 76 56" stroke="#FFF9E8" strokeWidth="4" strokeLinecap="round" />
      <Path d="M55 66C58 70 63 70 66 66" stroke="#FFF9E8" strokeWidth="3" strokeLinecap="round" />

      {/* Collo e corpo */}
      <Rect x="51" y="87" width="18" height="10" rx="5" fill="#16442F" />
      <Path d="M34 96C39 91 48 90 60 90C72 90 81 92 86 98L91 121C92 128 86 133 78 133H42C34 133 28 128 29 121L34 96Z" fill="url(#binAiShell)" stroke="#123D2C" strokeWidth="4" />
      <Path d="M35 105C43 111 77 111 85 105L88 121C89 128 83 132 76 132H44C37 132 31 128 32 121L35 105Z" fill="#E4E9D8" />
      <Path d="M60 106C54 106 50 110 50 116C50 123 60 132 60 132C60 132 70 123 70 116C70 110 66 106 60 106Z" fill="#28784A" />
      <Circle cx="60" cy="116" r="3.2" fill="#F8F7E9" />

      {/* Braccio sinistro e pollice alzato */}
      <Path d="M35 101C27 100 23 105 22 112L18 120C16 125 20 130 25 128L38 120" fill="#EDEBDD" stroke="#123D2C" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M21 112L19 99C18 94 21 90 25 91C29 92 30 96 29 102L29 107C34 102 39 104 40 109C41 114 37 121 32 124L25 129C19 132 13 128 14 122C14 118 17 114 21 112Z" fill="url(#binAiGreen)" stroke="#123D2C" strokeWidth="3.5" strokeLinejoin="round" />
      <Path d="M21 115L29 118M20 121L27 124" stroke="#9BCB83" strokeWidth="2" strokeLinecap="round" opacity="0.8" />

      {/* Braccio destro */}
      <Path d="M84 101C93 101 98 108 96 116L91 125C88 130 81 128 80 123L78 113" fill="#EDEBDD" stroke="#123D2C" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M81 111C84 105 91 105 94 110C97 115 93 123 88 126C82 129 76 125 76 119C76 116 78 113 81 111Z" fill="url(#binAiGreen)" stroke="#123D2C" strokeWidth="3" />

      {/* Gambe e stivaletti */}
      <Path d="M43 130L42 137M76 130L78 137" stroke="#123D2C" strokeWidth="7" strokeLinecap="round" />
      <Path d="M30 135C30 130 35 128 42 130L49 135C53 139 51 144 45 144H28C22 144 21 140 25 137L30 135Z" fill="url(#binAiGreen)" stroke="#123D2C" strokeWidth="3" />
      <Path d="M72 135C76 129 83 129 88 133L96 138C100 142 97 145 91 145H74C68 145 67 140 72 135Z" fill="url(#binAiGreen)" stroke="#123D2C" strokeWidth="3" />

      {/* Scintille */}
      <Path d="M8 74L12 70M5 84L11 83M107 33L111 29M111 42L116 41" stroke="#4B9654" strokeWidth="3" strokeLinecap="round" />
    </Svg>
  );
}

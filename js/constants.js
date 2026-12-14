/* Paper sizes (in mm) and default tool configurations */
(function (App) {
  'use strict';

  var PAPER_MM = {
    A4:     { w: 210,   h: 297,   label: 'A4' },
    A3:     { w: 297,   h: 420,   label: 'A3' },
    A5:     { w: 148,   h: 210,   label: 'A5' },
    Letter: { w: 215.9, h: 279.4, label: 'Letter' },
    Legal:  { w: 215.9, h: 355.6, label: 'Legal' },
    SRA3:   { w: 320,   h: 450,   label: 'SRA3' },
    '12x18':{ w: 304.8, h: 457.2, label: '12×18″' }
  };

  function defaultImageSettings() {
    return {
      pageSize: 'A4',
      orientation: 'portrait',
      customWmm: 210,
      customHmm: 297,
      linkMargins: true,
      marginTopMm: 10,
      marginRightMm: 10,
      marginBottomMm: 10,
      marginLeftMm: 10,
      fitMode: 'contain',
      scalePct: 100,
      alignX: 'center',
      alignY: 'center',
      offsetXmm: 0,
      offsetYmm: 0,
      nudgeStepMm: 5,
      rotation: 0,
      bgColor: '#ffffff',
      clipToMargins: true
    };
  }

  App.Constants = {
    PAPER_MM: PAPER_MM,
    defaultImageSettings: defaultImageSettings
  };
})(window.SheetForge);

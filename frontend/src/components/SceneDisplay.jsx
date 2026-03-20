import React from 'react';
import ZubiUltraBanner from './HyperZubi'; 

const SceneDisplay = ({ frameImage }) => {
  return (
    <>
      <div className="zubi-container">
        <ZubiUltraBanner />
      </div>
      <div className="image-frame">
        <img 
          key={frameImage} 
          src={frameImage} 
          className="frame-image"
          alt="Scene"
        />
      </div>
    </>
  );
};

export default SceneDisplay;
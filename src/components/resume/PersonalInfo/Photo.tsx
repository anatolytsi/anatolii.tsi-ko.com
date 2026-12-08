import { useEffect, useState } from "react";

import { uploadFile } from '../common/api-helpers';
import { IPersonalInfoCommonProps } from "./common"
import { imageSrcSet } from "@/lib/image-variants";


const PhotoUpload = ({children, isEditing, uploadPhoto}: any) => {
    if (isEditing) {
      return (
        <>
          <input type="file" onChange={uploadPhoto} id="photoUpload" accept="image/*" style={{display: "none"}}/>
          <label htmlFor="photoUpload">
            {children}
          </label>
        </>
      )
    } else {
      return <>{children}</>;
    }
}

const COMPONENT = 'resume';

export const Photo = ({ personalInfo, styles, setter, forExport, isEditing }: IPersonalInfoCommonProps) => {
    const [photoExist, setPhotoExist] = useState(false);
    const photoSrc = personalInfo?.photoSrc;
    const photoSrcSet = imageSrcSet(photoSrc);

    useEffect(() => {
      if (!photoSrc) return;
      let cancelled = false;
      fetch(photoSrc).then(
        (response) => { if (!cancelled) setPhotoExist(response.ok); },
        () => { if (!cancelled) setPhotoExist(false); },
      );
      return () => { cancelled = true; };
    }, [photoSrc]);

    const handlePhotoUpload = (event: any) => {
        if (event.target.files.length > 0) {
            const loadedFile = event.target.files[0];
            if (!loadedFile.type.startsWith("image")) {
                alert("Please select a valid image");
                return;
            }
            const filePreviewUrl = URL.createObjectURL(loadedFile);
            setter({...personalInfo, photoSrc: filePreviewUrl});
            const body = new FormData();
            body.append('media', loadedFile);
            uploadFile(COMPONENT, 'file', body, (response) => setter({...personalInfo, photoSrc: response.data.data.urls[0]}));
        }
    };
    return (
        <PhotoUpload isEditing={isEditing} uploadPhoto={handlePhotoUpload}>
            { forExport || (photoExist && personalInfo?.photoSrc) || isEditing ? 
                <img 
                    className={styles.avatar}
                    src={personalInfo?.photoSrc}
                    srcSet={photoSrcSet}
                    sizes={photoSrcSet && "100px"}
                    alt="Avatar"
                    draggable="false"
                />
            :<></>}
        </PhotoUpload>
    );
}

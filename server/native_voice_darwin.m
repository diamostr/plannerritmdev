//go:build darwin && cgo

#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>

// Operations on the recorder are serialized by voiceSession.mu. The recorder
// belongs to the bundled Ritm process (not the osascript/WebKit window).
static AVAudioRecorder *ritmRecorder = nil;

int ritmMicStatus(void) {
    @autoreleasepool {
        return (int)[AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio];
    }
}

void ritmMicAsk(void) {
    @autoreleasepool {
        [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL granted) {
            (void)granted;
        }];
    }
}

int ritmMicStart(const char *path) {
    @autoreleasepool {
        if (ritmRecorder != nil) return 0;
        NSError *error = nil;
        NSDictionary *settings = @{
            AVFormatIDKey: @(kAudioFormatMPEG4AAC),
            AVSampleRateKey: @22050,
            AVNumberOfChannelsKey: @1,
            AVEncoderBitRateKey: @40000,
            AVEncoderAudioQualityKey: @(AVAudioQualityMedium)
        };
        AVAudioRecorder *rec = [[AVAudioRecorder alloc] initWithURL:[NSURL fileURLWithPath:[NSString stringWithUTF8String:path]]
                                                        settings:settings error:&error];
        if (rec == nil || ![rec prepareToRecord] || ![rec recordForDuration:60.0]) {
            [rec stop];
            [rec release];
            return 0;
        }
        ritmRecorder = rec;
        return 1;
    }
}

void ritmMicStop(void) {
    @autoreleasepool {
        [ritmRecorder stop];
        [ritmRecorder release];
        ritmRecorder = nil;
    }
}

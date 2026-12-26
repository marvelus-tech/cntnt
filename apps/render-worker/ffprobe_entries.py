"""Shared ffprobe -show_entries stream keys (rotation comes from -show_streams JSON)."""

FFPROBE_STREAM_SHOW_ENTRIES = (
    "stream=index,codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,"
    "sample_rate,channels"
)

FFPROBE_FORMAT_SHOW_ENTRIES = "format=duration,format_name,size,bit_rate"